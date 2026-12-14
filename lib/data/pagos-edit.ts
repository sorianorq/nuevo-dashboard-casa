import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isOwner, isPerson, OWNER_LABEL, type Owner, type Person } from "@/lib/balance";
import {
  isOthersName,
  OTHERS_NAME,
  PAYMENT_METHOD_KINDS,
  round2,
  type PaidBy,
  type PaymentMethod,
  type PaymentMethodKind,
} from "@/lib/calc/pagos";
import { getDataContext, type DataContext } from "./session";
import { fetchAll } from "./query";
import { similarityKey } from "@/lib/import/normalize";
import { listPagosConcepts } from "./pagos";

/**
 * Altas y cambios de gastos que no vienen del banco (`amex_expenses`):
 *  - sin Amex: se elige el Balance, el medio de pago (`wallet` y `paid_by` =
 *    su dueño) y el concepto del Balance, que decide dónde cuenta;
 *  - con Amex (`wallet = 'amex'`, registro aparte que no suma en ningún
 *    Balance; decisión de Ricardo, 14/12/2026): se elige quién lo paga
 *    (`paid_by` = la persona, u «otros» si es Casa), el concepto (de
 *    cualquier Balance, informativo) y si está pendiente de abonar (solo si lo
 *    paga una persona);
 *  - el concepto es obligatorio: si no se elige, «Otros gastos» del Balance
 *    (o de quien paga), que se crea si no existe.
 * Los gastos que salen de una compra (`purchase_id`) se cambian desde Supermercado.
 */

export type PaymentInput = {
  date: string;
  description: string;
  amount: number;
  amex: boolean;
  /** Sin Amex, Balance del gasto; con Amex, quién lo paga. */
  owner: Owner;
  /** Con Amex y si lo paga una persona: pendiente de abonar a Casa. */
  pending: boolean;
  /** null = «Otros gastos» de ese Balance. */
  conceptId: string | null;
  paymentMethodId: string | null;
  comment: string;
};

const dbError = (e: { message: string }) => new Error(`Error de base de datos: ${e.message}`);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function loadExisting(id: string) {
  if (!UUID.test(id)) throw new Error("Gasto no válido.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("amex_expenses")
    .select("id, wallet, paid_by, purchase_id, concept_id, concept")
    .eq("id", id)
    .maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw new Error("No se encontró el gasto (o no hay permiso para verlo).");
  if (data.purchase_id) throw new Error("Este gasto sale de una compra: cámbialo desde Supermercado.");
  return data;
}

/** «Otros gastos» del Balance; en un Balance visible se crea si no existe. */
async function othersConcept(ctx: DataContext, owner: Owner, concepts: { id: string; owner: Owner; name: string; archived: boolean }[]) {
  const found = concepts.find((c) => c.owner === owner && !c.archived && isOthersName(c.name));
  if (found) return found.id;
  if (!ctx.allowedOwners.includes(owner)) {
    throw new Error(`No se encuentra «${OTHERS_NAME}» en el Balance de ${OWNER_LABEL[owner]}: elige un concepto.`);
  }
  const supabase = await createClient();
  // Puede existir con otro tipo o archivado: no se duplica el nombre (única owner + concepto).
  const { data: same, error: sameError } = await supabase
    .from("andrea_concepts")
    .select("id, kind, archived")
    .eq("owner", owner)
    .ilike("concept", OTHERS_NAME);
  if (sameError) throw dbError(sameError);
  if (same?.length) {
    throw new Error(`«${OTHERS_NAME}» de ${OWNER_LABEL[owner]} existe pero no es un concepto de Pagos activo: revísalo en Balances.`);
  }
  const rows = await fetchAll((a, b) =>
    supabase.from("andrea_concepts").select("id, sort_order").eq("owner", owner).eq("section", "gastos").order("id").range(a, b),
  );
  const sortOrder = rows.reduce((m, r) => Math.max(m, Number(r.sort_order) || 0), 0) + 10;
  const { data, error } = await supabase
    .from("andrea_concepts")
    .insert({
      user_id: ctx.userId,
      owner,
      concept: OTHERS_NAME,
      section: "gastos",
      kind: "linked",
      link_source: "pagos",
      parent_id: null,
      pagos_visible: true,
      sort_order: sortOrder,
      archived: false,
    })
    .select("id")
    .single();
  if (error) throw dbError(error);
  return String(data.id);
}

function clean(input: PaymentInput) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date))) throw new Error("Fecha no válida.");
  const year = Number(input.date.slice(0, 4));
  if (year < 2000 || year > 2100) throw new Error("Fecha no válida.");
  const description = input.description.trim().replace(/\s+/g, " ");
  if (!description) throw new Error("Escribe una descripción.");
  if (description.length > 120) throw new Error("La descripción es demasiado larga.");
  if (typeof input.amount !== "number" || !Number.isFinite(input.amount) || input.amount <= 0 || input.amount >= 1e6) {
    throw new Error("Importe no válido.");
  }
  const comment = input.comment.trim();
  if (comment.length > 500) throw new Error("El comentario es demasiado largo.");
  if (!isOwner(input.owner)) throw new Error("Balance no válido.");
  return { description, amount: round2(input.amount), comment: comment || null };
}

export async function savePayment(id: string | null, input: PaymentInput): Promise<{ id: string }> {
  const ctx = await getDataContext();
  const c = clean(input);
  const existing = id ? await loadExisting(id) : null;

  let wallet: string;
  let paidBy: PaidBy;
  let paymentMethodId: string | null = null;
  if (input.amex) {
    wallet = "amex";
    paidBy = isPerson(input.owner) ? input.owner : "otros";
  } else {
    if (!input.paymentMethodId || !UUID.test(input.paymentMethodId)) throw new Error("Elige el medio de pago.");
    const supabase = await createClient();
    const { data, error } = await supabase.from("payment_methods").select("id, owner").eq("id", input.paymentMethodId).maybeSingle();
    if (error) throw dbError(error);
    if (!data || !isPerson(data.owner)) throw new Error("Ese medio de pago no existe.");
    paymentMethodId = input.paymentMethodId;
    wallet = paidBy = data.owner;
  }

  // Concepto obligatorio, del Balance elegido.
  const concepts = await listPagosConcepts(ctx);
  let conceptId: string;
  if (input.conceptId) {
    const concept = concepts.find((x) => x.id === input.conceptId);
    const keepsOld = existing && String(existing.concept_id) === input.conceptId;
    // Con Amex el concepto puede ser de otro Balance (p. ej. «Casa › Amazon» pagado por Ricardo).
    if (!concept || (!input.amex && concept.owner !== input.owner) || (concept.archived && !keepsOld)) {
      throw new Error("Ese concepto no es del Balance elegido.");
    }
    conceptId = concept.id;
  } else {
    conceptId = await othersConcept(ctx, input.owner, concepts);
  }

  const fields = {
    expense_date: input.date,
    concept: c.description,
    amount: c.amount,
    paid_by: paidBy,
    wallet,
    payment_method_id: paymentMethodId,
    concept_id: conceptId,
    pending: input.amex && paidBy !== "otros" && input.pending === true,
    comments: c.comment,
  };
  const supabase = await createClient();
  if (existing) {
    const { data, error } = await supabase.from("amex_expenses").update(fields).eq("id", existing.id).select("id");
    if (error) throw dbError(error);
    if (!data?.length) throw new Error("No se pudo cambiar el gasto (sin permiso).");
    return { id: String(existing.id) };
  }
  const { data, error } = await supabase
    .from("amex_expenses")
    .insert({ ...fields, user_id: ctx.userId })
    .select("id")
    .single();
  if (error) throw dbError(error);
  return { id: String(data.id) };
}

/**
 * Formulario sencillo (Ricardo, 14/12/2026): Amex u Otros, fecha, importe,
 * descripción, quién lo paga y si está pendiente de abonar a Casa.
 *  - Amex: `wallet = 'amex'`; lo paga Casa (`paid_by = 'otros'`, nunca
 *    pendiente), Ricardo o Andrea.
 *  - Otros: `wallet = 'otros'` (script 23); lo paga Ricardo o Andrea.
 * Ninguno de los dos suma en un Balance. Al cambiar un gasto se conservan su
 * concepto, medio de pago y comentario.
 */
export type SimpleExpenseInput = {
  kind: "amex" | "otros";
  date: string;
  description: string;
  amount: number;
  payer: Owner;
  pending: boolean;
};

export async function saveSimpleExpense(id: string | null, input: SimpleExpenseInput): Promise<{ id: string }> {
  const ctx = await getDataContext();
  if (input.kind !== "amex" && input.kind !== "otros") throw new Error("Elige Amex u Otros.");
  const c = clean({ ...input, amex: input.kind === "amex", owner: input.payer, conceptId: null, paymentMethodId: null, comment: "" });
  if (input.kind === "otros" && !isPerson(input.payer)) throw new Error("En «Otros» lo paga Ricardo o Andrea.");
  const existing = id ? await loadExisting(id) : null;
  if (existing && existing.wallet !== "amex" && existing.wallet !== "otros") {
    throw new Error("Este gasto es de un Balance: cámbialo desde su Balance.");
  }
  const paidBy: PaidBy = isPerson(input.payer) ? input.payer : "otros";
  const fields = {
    expense_date: input.date,
    concept: c.description,
    amount: c.amount,
    paid_by: paidBy,
    wallet: input.kind,
    pending: paidBy !== "otros" && input.pending === true,
  };
  const supabase = await createClient();
  if (existing) {
    const { data, error } = await supabase.from("amex_expenses").update(fields).eq("id", existing.id).select("id");
    if (error) throw dbError(error);
    if (!data?.length) throw new Error("No se pudo cambiar el gasto (sin permiso).");
    return { id: String(existing.id) };
  }
  const { data, error } = await supabase
    .from("amex_expenses")
    .insert({ ...fields, concept_id: null, payment_method_id: null, comments: null, user_id: ctx.userId })
    .select("id")
    .single();
  if (error) {
    if (input.kind === "otros" && /row-level security/i.test(error.message)) {
      throw new Error("Para guardar gastos «Otros» falta ejecutar el script 23 en Supabase.");
    }
    throw dbError(error);
  }
  return { id: String(data.id) };
}

export async function deletePayment(id: string) {
  await getDataContext();
  const existing = await loadExisting(id);
  const supabase = await createClient();
  const { data, error } = await supabase.from("amex_expenses").delete().eq("id", existing.id).select("id");
  if (error) throw dbError(error);
  if (!data?.length) throw new Error("No se pudo borrar el gasto (sin permiso).");
}

/**
 * Pone el concepto de un gasto de la Amex a todos los del mismo comercio
 * (misma descripción sin números) que aún no tienen ninguno. No toca los que
 * ya tienen concepto ni los de compras del Súper.
 */
export async function spreadAmexConcept(paymentId: string): Promise<number> {
  await getDataContext();
  const source = await loadExisting(paymentId);
  const key = similarityKey(String(source.concept ?? ""));
  if (source.wallet !== "amex" || !source.concept_id || !key) return 0;
  const conceptId = String(source.concept_id);
  const supabase = await createClient();
  const rows = await fetchAll((a, b) =>
    supabase
      .from("amex_expenses")
      .select("id, concept")
      .eq("wallet", "amex")
      .is("concept_id", null)
      .is("purchase_id", null)
      .order("id")
      .range(a, b),
  );
  const ids = rows.filter((r) => similarityKey(String(r.concept ?? "")) === key).map((r) => String(r.id));
  let updated = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase
      .from("amex_expenses")
      .update({ concept_id: conceptId })
      .in("id", ids.slice(i, i + 200))
      .is("concept_id", null)
      .select("id");
    if (error) throw dbError(error);
    updated += data?.length ?? 0;
  }
  return updated;
}

/** «+ Nuevo» medio de pago de una persona (la propia; admin, cualquiera). */
export async function createPaymentMethod(name: string, kind: PaymentMethodKind, person: Person): Promise<PaymentMethod> {
  const ctx = await getDataContext();
  if (!isPerson(person) || !ctx.allowedOwners.includes(person)) throw new Error("Solo puedes crear tus propios medios de pago.");
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) throw new Error("Escribe el nombre del medio de pago.");
  if (clean.length > 40) throw new Error("El nombre es demasiado largo.");
  if (!PAYMENT_METHOD_KINDS.includes(kind)) throw new Error("Tipo no válido.");
  const supabase = await createClient();
  const { data: same, error: sameError } = await supabase
    .from("payment_methods")
    .select("id, name, kind, archived, sort_order")
    .eq("owner", person);
  if (sameError) throw dbError(sameError);
  const dup = (same ?? []).find((m) => String(m.name).toLowerCase() === clean.toLowerCase());
  if (dup) {
    if (dup.archived) throw new Error("Ya existe con ese nombre, archivado.");
    throw new Error("Ya tienes un medio de pago con ese nombre.");
  }
  const sortOrder = (same ?? []).reduce((m, r) => Math.max(m, Number(r.sort_order) || 0), 0) + 10;
  const { data, error } = await supabase
    .from("payment_methods")
    .insert({ owner: person, name: clean, kind, sort_order: sortOrder, archived: false })
    .select("id")
    .single();
  if (error) throw dbError(error);
  return { id: String(data.id), owner: person, name: clean, kind, archived: false };
}

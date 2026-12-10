import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isOwner, OWNERS, PEOPLE, type Person } from "@/lib/balance";
import {
  balanceOf,
  isPaidBy,
  type ConceptRef,
  type PagosConcept,
  type Payment,
  type PaymentMethod,
} from "@/lib/calc/pagos";
import { monthEnd, monthStart, type YearMonth } from "@/lib/months";
import { assertOwner, type DataContext } from "./session";
import { fetchAll, num } from "./query";

/**
 * Gastos que no vienen del banco (tabla `amex_expenses`): los de la American
 * Express (`wallet = 'amex'`) y los apuntados a mano (`wallet` = la persona
 * dueña del medio de pago). El concepto decide el Balance en el que cuentan;
 * los de la Amex sin concepto cuentan en Casa. Los que salen de una compra
 * (`purchase_id`) cuentan en Supermercado.
 */

const dbError = (e: { message: string }) => new Error(`Error de base de datos: ${e.message}`);

const COLUMNS =
  "id, expense_date, concept, amount, paid_by, pending, comments, concept_id, purchase_id, wallet, payment_method_id, import_hash";

export function toPayment(r: Record<string, unknown>): Payment {
  return {
    id: String(r.id),
    date: String(r.expense_date),
    description: typeof r.concept === "string" ? r.concept : "",
    amount: num(r.amount),
    paidBy: isPaidBy(r.paid_by) ? r.paid_by : null,
    pending: r.pending === true,
    comment: typeof r.comments === "string" && r.comments.trim() ? r.comments : null,
    conceptId: r.concept_id ? String(r.concept_id) : null,
    purchaseId: r.purchase_id ? String(r.purchase_id) : null,
    wallet: String(r.wallet ?? ""),
    paymentMethodId: r.payment_method_id ? String(r.payment_method_id) : null,
    sumanzaId: typeof r.import_hash === "string" && r.import_hash.startsWith("sz:") ? r.import_hash.slice(3) : null,
  };
}

/**
 * Conceptos en los que se puede poner un gasto, de los tres Balances: los
 * automáticos (`kind = 'linked'`) de Gastos e Inversión.
 */
export async function listPagosConcepts(ctx: DataContext): Promise<PagosConcept[]> {
  const supabase = await createClient();
  const rows = await fetchAll((a, b) =>
    supabase
      .from("andrea_concepts")
      .select("id, owner, concept, archived, sort_order")
      .in("owner", ctx.allowedOwners)
      .eq("kind", "linked")
      .neq("section", "ingresos")
      .order("id")
      .range(a, b),
  );
  return rows
    .flatMap((r) =>
      isOwner(r.owner)
        ? [
            {
              id: String(r.id),
              owner: r.owner,
              name: String(r.concept),
              archived: r.archived === true,
              sortOrder: Number.isFinite(Number(r.sort_order)) ? Number(r.sort_order) : 9999,
            },
          ]
        : [],
    )
    .sort((a, b) => OWNERS.indexOf(a.owner) - OWNERS.indexOf(b.owner) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "es"));
}

/** Nombre y Balance de cada concepto usado (los del formulario y cualquier otro que lleve un gasto). */
async function conceptRefs(ctx: DataContext, concepts: PagosConcept[], ids: string[]) {
  const refs: Record<string, ConceptRef> = {};
  for (const c of concepts) refs[c.id] = { owner: c.owner, name: c.name };
  const missing = [...new Set(ids)].filter((id) => !refs[id]);
  if (missing.length) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("andrea_concepts")
      .select("id, owner, concept")
      .in("id", missing)
      .in("owner", ctx.allowedOwners);
    if (error) throw dbError(error);
    for (const r of data ?? []) if (isOwner(r.owner)) refs[String(r.id)] = { owner: r.owner, name: String(r.concept) };
  }
  return refs;
}

/** Historial para sugerir concepto: gastos ya clasificados (descripción → concepto). */
async function suggestionHistory() {
  const supabase = await createClient();
  const rows = await fetchAll((a, b) =>
    supabase
      .from("amex_expenses")
      .select("id, expense_date, concept, concept_id")
      .not("concept_id", "is", null)
      .is("purchase_id", null)
      .order("id")
      .range(a, b),
  );
  return rows
    .filter((r) => typeof r.concept === "string" && r.concept.trim())
    .map((r) => ({ description: String(r.concept), conceptId: String(r.concept_id), date: String(r.expense_date) }));
}

/** Medios de pago de una persona (los archivados solo si se usan). */
async function paymentMethods(person: Person): Promise<PaymentMethod[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payment_methods")
    .select("id, owner, name, kind, sort_order, archived")
    .eq("owner", person)
    .order("sort_order", { ascending: true })
    .order("name");
  if (error) throw dbError(error);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    owner: person,
    name: String(r.name),
    kind: r.kind === "tarjeta" || r.kind === "efectivo" ? r.kind : "otro",
    archived: r.archived === true,
  }));
}

/** Gasto de la Amex o apuntado a mano, listo para mezclarlo con los movimientos del banco. */
export type ManualRow = {
  payment: Payment;
  /** «Amex», el medio de pago o «Sin medio de pago». */
  means: string;
  /** Nombre del concepto o null si no tiene. */
  concept: string | null;
};

/**
 * Gastos del Balance activo que no vienen del banco, de un mes (o de todos,
 * con `ym` null): los que llevan un concepto suyo y, sin concepto, los de la
 * Amex en Casa y los demás en quien los pagó. Las compras del Súper no entran.
 */
export async function listPayments(ctx: DataContext, ym: YearMonth | null): Promise<ManualRow[]> {
  assertOwner(ctx, ctx.owner);
  const supabase = await createClient();
  const [rows, methodLists, concepts] = await Promise.all([
    fetchAll((a, b) => {
      let q = supabase.from("amex_expenses").select(COLUMNS).is("purchase_id", null);
      if (ym) q = q.gte("expense_date", monthStart(ym)).lte("expense_date", monthEnd(ym));
      return q.order("id").range(a, b);
    }),
    Promise.all(PEOPLE.map(paymentMethods)),
    listPagosConcepts(ctx),
  ]);
  const payments = rows.map(toPayment);
  const refs = await conceptRefs(ctx, concepts, payments.map((p) => p.conceptId).filter((id): id is string => id !== null));
  const methodName = new Map(methodLists.flat().map((m) => [m.id, m.name]));
  return payments
    .filter((p) => balanceOf(p, refs) === ctx.owner)
    .sort((a, b) => b.date.localeCompare(a.date) || a.description.localeCompare(b.description, "es"))
    .map((p) => ({
      payment: p,
      means: p.wallet === "amex" ? "Amex" : ((p.paymentMethodId && methodName.get(p.paymentMethodId)) ?? "Sin medio de pago"),
      concept: p.conceptId ? (refs[p.conceptId]?.name ?? null) : null,
    }));
}

export type QuickAddData = {
  /** Medios de pago de los dos (cada uno con su dueño). */
  methods: PaymentMethod[];
  concepts: PagosConcept[];
  history: { description: string; conceptId: string; date: string }[];
};

/** Datos del formulario de gasto. */
export async function getQuickAddData(ctx: DataContext): Promise<QuickAddData> {
  const [methods, concepts, history] = await Promise.all([
    Promise.all(PEOPLE.map(paymentMethods)),
    listPagosConcepts(ctx),
    suggestionHistory(),
  ]);
  return { methods: methods.flat(), concepts, history };
}

import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isOwner, OWNERS, PEOPLE, type Owner, type Person } from "@/lib/balance";
import {
  amexCycle,
  amexPayer,
  amexPeriod,
  balanceOf,
  isPaidBy,
  round2,
  type ConceptRef,
  type PagosConcept,
  type Payment,
  type PaymentMethod,
} from "@/lib/calc/pagos";
import { monthEnd, monthStart, type YearMonth } from "@/lib/months";
import { assertOwner, type DataContext } from "./session";
import { fetchAll, num } from "./query";

/**
 * Gastos que no vienen del banco (tabla `amex_expenses`):
 *  - los de la American Express (`wallet = 'amex'`): registro aparte, con quién
 *    lo paga, concepto y si está pendiente de abonar. No suman en ningún
 *    Balance (decisión de Ricardo, 14/12/2026);
 *  - los apuntados a mano (`wallet` = la persona dueña del medio de pago): el
 *    concepto decide el Balance en el que cuentan.
 * Los que salen de una compra (`purchase_id`) cuentan en Supermercado.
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
 * Gastos apuntados a mano del Balance activo, de un mes (o de todos, con `ym`
 * null): los que llevan un concepto suyo y, sin concepto, los de quien los
 * pagó. Ni los de la Amex (van en su módulo) ni las compras del Súper.
 */
export async function listPayments(ctx: DataContext, ym: YearMonth | null): Promise<ManualRow[]> {
  assertOwner(ctx, ctx.owner);
  const supabase = await createClient();
  const [rows, methodLists, concepts] = await Promise.all([
    fetchAll((a, b) => {
      let q = supabase.from("amex_expenses").select(COLUMNS).is("purchase_id", null).neq("wallet", "amex");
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
      means: (p.paymentMethodId && methodName.get(p.paymentMethodId)) ?? "Sin medio de pago",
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

// --- American Express --------------------------------------------------------

export type AmexData = {
  /** Gastos de la Amex del mes, del más reciente al más antiguo. */
  month: Payment[];
  /** Pendientes de abonar (todas las fechas). */
  pending: Payment[];
  spent: number;
  pendingTotal: number;
  /** Gastado en el mes según quién lo paga. */
  byPayer: Record<Owner, number>;
  /** Cuadre del periodo de la Amex que cierra el 26 de este mes (del 27 anterior al 26). */
  cycle: ReturnType<typeof amexCycle> & { from: string; to: string };
  refs: Record<string, ConceptRef>;
  /**
   * Lo que Ricardo y Andrea han pasado a la cuenta de Casa en ese periodo:
   * movimientos de Casa con concepto «Traspaso Ricardo» / «Traspaso Andrea»
   * (las transferencias periódicas llevan otro concepto y no entran).
   */
  transfers: Record<Person, number>;
};

/** Conceptos de Casa que son traspasos de cada persona (decisión de Ricardo, 02/12/2026). */
const TRANSFER_CONCEPTS: Record<Person, string> = { ricardo: "Traspaso Ricardo", andrea: "Traspaso Andrea" };

async function casaTransfers(ctx: DataContext, period: { from: string; to: string }): Promise<Record<Person, number>> {
  assertOwner(ctx, "casa");
  const supabase = await createClient();
  const { data: concepts, error } = await supabase
    .from("andrea_concepts")
    .select("id, concept")
    .eq("owner", "casa")
    .in("concept", Object.values(TRANSFER_CONCEPTS));
  if (error) throw dbError(error);
  const personOf = new Map<string, Person>();
  for (const c of concepts ?? []) {
    const person = PEOPLE.find((p) => TRANSFER_CONCEPTS[p] === c.concept);
    if (person) personOf.set(String(c.id), person);
  }
  const out: Record<Person, number> = { ricardo: 0, andrea: 0 };
  if (!personOf.size) return out;
  const rows = await fetchAll((a, b) =>
    supabase
      .from("transactions")
      .select("id, amount, concept_id")
      .eq("owner", "casa")
      .eq("flow", "normal")
      .in("concept_id", [...personOf.keys()])
      .gte("transaction_date", period.from)
      .lte("transaction_date", period.to)
      .order("id")
      .range(a, b),
  );
  for (const r of rows) {
    const person = personOf.get(String(r.concept_id));
    if (person) out[person] = round2(out[person] + num(r.amount));
  }
  return out;
}

/** Módulo Amex: gastos del mes, pendientes de abonar y cuadre del periodo. */
export async function getAmex(ctx: DataContext, ym: YearMonth): Promise<AmexData> {
  const supabase = await createClient();
  const period = amexPeriod(ym);
  const amexBetween = (from: string, to: string) =>
    fetchAll((a, b) =>
      supabase.from("amex_expenses").select(COLUMNS).eq("wallet", "amex").gte("expense_date", from).lte("expense_date", to).order("id").range(a, b),
    );
  const [monthRows, pendingRows, periodRows, concepts, transfers] = await Promise.all([
    amexBetween(monthStart(ym), monthEnd(ym)),
    fetchAll((a, b) => supabase.from("amex_expenses").select(COLUMNS).eq("wallet", "amex").eq("pending", true).order("id").range(a, b)),
    amexBetween(period.from, period.to),
    listPagosConcepts(ctx),
    casaTransfers(ctx, period),
  ]);

  const byDate = (a: Payment, b: Payment) => b.date.localeCompare(a.date) || a.description.localeCompare(b.description, "es");
  const month = monthRows.map(toPayment).sort(byDate);
  const pending = pendingRows.map(toPayment).sort(byDate);
  const ids = [...month, ...pending].map((p) => p.conceptId).filter((id): id is string => id !== null);
  const refs = await conceptRefs(ctx, concepts, ids);
  const byPayer: Record<Owner, number> = { casa: 0, andrea: 0, ricardo: 0 };
  for (const p of month) {
    const o = amexPayer(p);
    byPayer[o] = round2(byPayer[o] + p.amount);
  }
  return {
    month,
    pending,
    spent: round2(month.reduce((s, p) => s + p.amount, 0)),
    pendingTotal: round2(pending.reduce((s, p) => s + p.amount, 0)),
    byPayer,
    cycle: { ...amexCycle(periodRows.map(toPayment)), ...period },
    refs,
    transfers,
  };
}

/** Gastos de la Amex de los 3 días antes y después del mes (para enlazar cargos del borde con Sumanza). */
export async function amexEdgePayments(ym: YearMonth): Promise<Payment[]> {
  const shift = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
  const supabase = await createClient();
  const [before, after] = await Promise.all([
    supabase.from("amex_expenses").select(COLUMNS).eq("wallet", "amex").gte("expense_date", shift(monthStart(ym), -3)).lt("expense_date", monthStart(ym)),
    supabase.from("amex_expenses").select(COLUMNS).eq("wallet", "amex").gt("expense_date", monthEnd(ym)).lte("expense_date", shift(monthEnd(ym), 3)),
  ]);
  for (const r of [before, after]) if (r.error) throw dbError(r.error);
  return [...(before.data ?? []), ...(after.data ?? [])].map((r) => toPayment(r as Record<string, unknown>));
}

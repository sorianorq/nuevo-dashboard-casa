import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isOwner, isPerson, OWNER_LABEL, OWNERS, type Owner, type Person } from "@/lib/balance";
import {
  amexCycle,
  amexPayer,
  amexPeriod,
  amexPeriodOf,
  balanceOf,
  matchTransfers,
  type TransferIn,
  type TransferProposal,
  isPaidBy,
  round2,
  type ConceptRef,
  type PagosConcept,
  type Payment,
  type PaymentMethod,
} from "@/lib/calc/pagos";
import { addMonths, monthEnd, monthStart, type YearMonth } from "@/lib/months";
import { assertOwner, getDataContext, type DataContext } from "./session";
import { similarityKey } from "@/lib/import/normalize";
import { fetchAll, num } from "./query";

/**
 * Pagos (fase 4). Tabla `amex_expenses`:
 *  - American Express (`wallet = 'amex'`): compartida, la ven todos los roles.
 *  - Pagos personales (`wallet` = la persona): su dueño y admin.
 * Un gasto con concepto suma en el Balance de ese concepto (decisión de
 * Ricardo, 18/11/2026); los que salen de una compra (`purchase_id`) cuentan
 * en Supermercado.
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
 * Conceptos de Pagos de Casa, Andrea y Ricardo. Con el script 08, todos
 * (para apuntar un gasto en el Balance del otro); sin él, solo los de los
 * Balances visibles (`complete = false`).
 */
export async function listPagosConcepts(ctx: DataContext): Promise<{ concepts: PagosConcept[]; complete: boolean }> {
  const supabase = await createClient();
  const toConcept = (r: Record<string, unknown>): PagosConcept | null =>
    isOwner(r.owner)
      ? {
          id: String(r.id),
          owner: r.owner,
          name: String(r.concept),
          archived: r.archived === true,
          sortOrder: Number.isFinite(Number(r.sort_order)) ? Number(r.sort_order) : 9999,
        }
      : null;
  const sort = (list: PagosConcept[]) =>
    list.sort((a, b) => OWNERS.indexOf(a.owner) - OWNERS.indexOf(b.owner) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "es"));

  const rpc = await supabase.rpc("fc_pagos_concepts");
  if (!rpc.error) {
    const list = ((rpc.data ?? []) as Record<string, unknown>[]).map(toConcept).filter((c): c is PagosConcept => c !== null);
    return { concepts: sort(list), complete: true };
  }

  // Sin el script 08: lo que deja ver RLS (Casa + el propio Balance, o todo si admin).
  const rows = await fetchAll((a, b) =>
    supabase
      .from("andrea_concepts")
      .select("id, owner, concept, archived, sort_order, kind, link_source, pagos_visible")
      .in("owner", ctx.allowedOwners)
      .eq("kind", "linked")
      .order("id")
      .range(a, b),
  );
  const list = rows
    .filter((r) => r.link_source === "pagos" || r.pagos_visible === true)
    .map(toConcept)
    .filter((c): c is PagosConcept => c !== null);
  return { concepts: sort(list), complete: ctx.allowedOwners.length === OWNERS.length };
}

/** Nombre y Balance de cada concepto usado (los de Pagos y, si se ven, otros). */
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

export type AmexData = {
  /** Gastos de la Amex del mes, del más reciente al más antiguo. */
  month: Payment[];
  /** Pendientes de traspaso (todas las fechas). */
  pending: Payment[];
  spent: number;
  pendingTotal: number;
  /** Gastado en el mes según quién lo paga (Ricardo, Andrea o Casa sin traspaso). */
  byPayer: Record<Owner, number>;
  /** Cuadre del periodo de la Amex que cierra el 26 de este mes (del 27 anterior al 26). */
  cycle: ReturnType<typeof amexCycle> & { from: string; to: string };
  concepts: PagosConcept[];
  /** false = falta el script 08 (no se ven los conceptos del otro). */
  conceptsComplete: boolean;
  refs: Record<string, ConceptRef>;
  history: { description: string; conceptId: string; date: string }[];
  /**
   * Traspasos de Ricardo y Andrea a la cuenta de Casa en el periodo de la Amex
   * (del 27 al 26, como `cycle`; movimientos de
   * Casa con concepto «Traspaso Ricardo» / «Traspaso Andrea»; las
   * transferencias periódicas llevan otro concepto y no entran).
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
    const person = (Object.keys(TRANSFER_CONCEPTS) as Person[]).find((p) => TRANSFER_CONCEPTS[p] === c.concept);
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

/** American Express del mes (sección compartida, cualquier rol). */
export async function getAmex(ym: YearMonth): Promise<AmexData> {
  const ctx = await getDataContext();
  const supabase = await createClient();
  const period = amexPeriod(ym);
  const [monthRows, pendingRows, periodRows, { concepts, complete }, history, transfers] = await Promise.all([
    fetchAll((a, b) =>
      supabase
        .from("amex_expenses")
        .select(COLUMNS)
        .eq("wallet", "amex")
        .gte("expense_date", monthStart(ym))
        .lte("expense_date", monthEnd(ym))
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase.from("amex_expenses").select(COLUMNS).eq("wallet", "amex").eq("pending", true).order("id").range(a, b),
    ),
    fetchAll((a, b) =>
      supabase
        .from("amex_expenses")
        .select(COLUMNS)
        .eq("wallet", "amex")
        .gte("expense_date", period.from)
        .lte("expense_date", period.to)
        .order("id")
        .range(a, b),
    ),
    listPagosConcepts(ctx),
    suggestionHistory(),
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
  const cycle = { ...amexCycle(periodRows.map(toPayment)), ...period };
  return {
    month,
    pending,
    spent: round2(month.reduce((s, p) => s + p.amount, 0)),
    pendingTotal: round2(pending.reduce((s, p) => s + p.amount, 0)),
    byPayer,
    cycle,
    concepts,
    conceptsComplete: complete,
    refs,
    history,
    transfers,
  };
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
    name: String(r.name),
    kind: r.kind === "tarjeta" || r.kind === "efectivo" ? r.kind : "otro",
    archived: r.archived === true,
  }));
}

/** Ids de los conceptos de un Balance (también los que no son de Pagos). */
async function conceptIdsOf(owner: Owner): Promise<Set<string>> {
  const supabase = await createClient();
  const rows = await fetchAll((a, b) =>
    supabase.from("andrea_concepts").select("id").eq("owner", owner).order("id").range(a, b),
  );
  return new Set(rows.map((r) => String(r.id)));
}

/** Gasto apuntado a mano, listo para mezclarlo con los movimientos del banco. */
export type ManualRow = {
  payment: Payment;
  /** Cómo se pagó: «Amex», el medio de pago o «Efectivo»; en Casa, con quién pagó delante. */
  means: string;
  /** Nombre del concepto (del Balance de la pestaña) o null si no tiene. */
  concept: string | null;
};

/**
 * Gastos apuntados a mano (`amex_expenses`) de un Balance en un mes, para la
 * lista de Movimientos. Cada gasto sale en una sola pestaña:
 *  - con concepto: en la del Balance de su concepto;
 *  - sin concepto: en la de quien lo pagó (los antiguos «otros», en Casa),
 *    que es el Balance que propone el formulario.
 * Solo los pagados SIN Amex (Bankinter, efectivo…): los de la Amex salen en la
 * pestaña Amex y en Movimientos › Casa (listAmexRows) y suman en Casa
 * (decisión de Ricardo, 04/12/2026). Las compras del Súper (`purchase_id`) no entran: cuentan en
 * Supermercado.
 */
/** Gastos apuntados a mano de un Balance, de un mes (o de todos, con `ym` null). */
export async function listManualPayments(ctx: DataContext, ym: YearMonth | null, owner: Owner): Promise<ManualRow[]> {
  if (!ctx.allowedOwners.includes(owner)) throw new Error("Balance no permitido para este usuario");
  const supabase = await createClient();
  const people = ctx.allowedOwners.filter((o): o is Person => isPerson(o));
  const [rows, ids, methodLists] = await Promise.all([
    fetchAll((a, b) => {
      let q = supabase
        .from("amex_expenses")
        .select(COLUMNS)
        .is("purchase_id", null)
        // Los de la Amex no suman en los Balances: solo salen en la pestaña Amex.
        .neq("wallet", "amex");
      if (ym) q = q.gte("expense_date", monthStart(ym)).lte("expense_date", monthEnd(ym));
      return q.order("id").range(a, b);
    }),
    conceptIdsOf(owner),
    Promise.all(people.map((p) => paymentMethods(p))),
  ]);

  const methodName = new Map(methodLists.flat().map((m) => [m.id, m.name]));
  const mine = rows
    .map(toPayment)
    .filter((p) => (p.conceptId ? ids.has(p.conceptId) : balanceOf(p, {}) === owner));
  const { concepts } = await listPagosConcepts(ctx);
  const refs = await conceptRefs(ctx, concepts, mine.map((p) => p.conceptId).filter((id): id is string => id !== null));

  return mine
    .sort((a, b) => b.date.localeCompare(a.date) || a.description.localeCompare(b.description, "es"))
    .map((p) => {
      const how = p.wallet === "amex" ? "Amex" : ((p.paymentMethodId && methodName.get(p.paymentMethodId)) ?? "Sin medio de pago");
      const who = p.paidBy && p.paidBy !== "otros" && p.paidBy !== owner ? `${OWNER_LABEL[p.paidBy]} · ` : "";
      return { payment: p, means: who + how, concept: p.conceptId ? (refs[p.conceptId]?.name ?? null) : null };
    });
}

/**
 * Gastos de la American Express (todos, pague quien pague: se cargan en la
 * cuenta principal de Casa) de un mes, o de todos con `ym` null, para
 * Movimientos › Casa (decisión de Ricardo, 03/12/2026). `means` = quién paga.
 */
export async function listAmexRows(ctx: DataContext, ym: YearMonth | null): Promise<ManualRow[]> {
  assertOwner(ctx, "casa");
  const supabase = await createClient();
  const rows = await fetchAll((a, b) => {
    let q = supabase.from("amex_expenses").select(COLUMNS).eq("wallet", "amex");
    if (ym) q = q.gte("expense_date", monthStart(ym)).lte("expense_date", monthEnd(ym));
    return q.order("id").range(a, b);
  });
  const payments = rows.map(toPayment);
  const { concepts } = await listPagosConcepts(ctx);
  const refs = await conceptRefs(ctx, concepts, payments.map((p) => p.conceptId).filter((id): id is string => id !== null));
  return payments
    .sort((a, b) => b.date.localeCompare(a.date) || a.description.localeCompare(b.description, "es"))
    .map((p) => ({
      payment: p,
      means: `Paga ${OWNER_LABEL[amexPayer(p)]}`,
      concept: p.conceptId ? (refs[p.conceptId]?.name ?? null) : null,
    }));
}

/** Lo gastado con la Amex por una persona en un periodo y lo que aún tiene pendiente de traspaso. */
export type AmexPersonControl = { spent: number; pending: number };

/** Control de la Amex frente a la cuenta principal de Casa (Movimientos › Casa). */
export type AmexControl = {
  /** Periodo en curso (del 27 al 26): se cargará en la cuenta hacia el día 2 siguiente. */
  current: { from: string; to: string; total: number; casa: number } & Record<Person, AmexPersonControl>;
  /** Periodo anterior: total apuntado y, si ya ha llegado, su recibo en la cuenta. */
  previous: { from: string; to: string; total: number; receipt: { date: string; amount: number } | null };
};

/**
 * Control de la Amex para Movimientos › Casa (decisión de Ricardo, 04/12/2026):
 * - periodo en curso: gastado (todo lo de la tarjeta, compras del Súper
 *   incluidas, porque todo se carga en la cuenta), por quién lo paga, y lo que
 *   Ricardo y Andrea tienen marcado como «pendiente de traspaso» (la misma
 *   marca que la pestaña Amex). No se usan los traspasos del banco: con el
 *   concepto «Traspaso <persona>» también se cubren otras cosas (recibos…);
 * - periodo anterior: total apuntado y su recibo en la cuenta principal (cargo
 *   de «American Express» después del cierre), para ver si cuadra o si aún no
 *   se ha cobrado.
 */
export async function getAmexControl(ctx: DataContext, today: string, mainAccountId: string): Promise<AmexControl> {
  assertOwner(ctx, "casa");
  const supabase = await createClient();
  const curYm = amexPeriodOf(today);
  const cur = amexPeriod(curYm);
  const prev = amexPeriod(addMonths(curYm, -1));
  const [rows, receipts] = await Promise.all([
    fetchAll((a, b) =>
      supabase
        .from("amex_expenses")
        .select(COLUMNS)
        .eq("wallet", "amex")
        .gte("expense_date", prev.from)
        .lte("expense_date", cur.to)
        .order("id")
        .range(a, b),
    ),
    supabase
      .from("transactions")
      .select("transaction_date, amount")
      .eq("owner", "casa")
      .eq("account_id", mainAccountId)
      .ilike("description", "%american express%")
      .lt("amount", 0)
      .gt("transaction_date", prev.to)
      .order("transaction_date")
      .limit(1),
  ]);
  if (receipts.error) throw dbError(receipts.error);
  const payments = rows.map(toPayment);
  const inCur = payments.filter((p) => p.date >= cur.from && p.date <= cur.to);
  const inPrev = payments.filter((p) => p.date >= prev.from && p.date <= prev.to);
  const sum = (list: Payment[]) => round2(list.reduce((s, p) => s + p.amount, 0));
  const person = (list: Payment[], who: Person): AmexPersonControl => {
    const mine = list.filter((p) => amexPayer(p) === who);
    return { spent: sum(mine), pending: sum(mine.filter((p) => p.pending)) };
  };
  const r = receipts.data?.[0];
  return {
    current: {
      ...cur,
      total: sum(inCur),
      casa: sum(inCur.filter((p) => amexPayer(p) === "casa")),
      ricardo: person(inCur, "ricardo"),
      andrea: person(inCur, "andrea"),
    },
    previous: {
      ...prev,
      total: sum(inPrev),
      receipt: r ? { date: String(r.transaction_date), amount: round2(-num(r.amount)) } : null,
    },
  };
}

/** Días hacia atrás en los que se buscan traspasos sin casar. */
const TRANSFER_LOOKBACK_DAYS = 60;

/** Traspasos de Ricardo y Andrea a Casa (por concepto) desde una fecha, con su persona. */
async function casaTransfersSince(from: string): Promise<TransferIn[]> {
  const supabase = await createClient();
  const { data: concepts, error } = await supabase
    .from("andrea_concepts")
    .select("id, concept")
    .eq("owner", "casa")
    .in("concept", Object.values(TRANSFER_CONCEPTS));
  if (error) throw dbError(error);
  const personOf = new Map<string, Person>();
  for (const c of concepts ?? []) {
    const person = (Object.keys(TRANSFER_CONCEPTS) as Person[]).find((p) => TRANSFER_CONCEPTS[p] === c.concept);
    if (person) personOf.set(String(c.id), person);
  }
  if (!personOf.size) return [];
  const rows = await fetchAll((a, b) =>
    supabase
      .from("transactions")
      .select("id, transaction_date, amount, concept_id")
      .eq("owner", "casa")
      .eq("flow", "normal")
      .gt("amount", 0)
      .in("concept_id", [...personOf.keys()])
      .gte("transaction_date", from)
      .order("id")
      .range(a, b),
  );
  return rows.flatMap((r) => {
    const person = personOf.get(String(r.concept_id));
    return person === "ricardo" || person === "andrea"
      ? [{ id: String(r.id), date: String(r.transaction_date), amount: round2(num(r.amount)), person }]
      : [];
  });
}

/**
 * Propuestas para casar traspasos con gastos de la Amex (Movimientos › Casa):
 * traspasos de Ricardo o Andrea de los últimos 60 días que aún no cubren
 * ningún gasto (`amex_expenses.transaction_id`), con los gastos pendientes de
 * traspaso de esa persona que suman exactamente su importe (matchTransfers).
 */
export async function getTransferProposals(ctx: DataContext, today: string): Promise<TransferProposal[]> {
  assertOwner(ctx, "casa");
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - TRANSFER_LOOKBACK_DAYS * 86_400_000).toISOString().slice(0, 10);
  const supabase = await createClient();
  const [transfers, pendingRows, linkedRows] = await Promise.all([
    casaTransfersSince(from),
    fetchAll((a, b) =>
      supabase
        .from("amex_expenses")
        .select(COLUMNS)
        .eq("wallet", "amex")
        .eq("pending", true)
        .in("paid_by", ["ricardo", "andrea"])
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase.from("amex_expenses").select("transaction_id").not("transaction_id", "is", null).order("id").range(a, b),
    ),
  ]);
  const linked = new Set(linkedRows.map((r) => String(r.transaction_id)));
  return matchTransfers(
    transfers.filter((t) => !linked.has(t.id)),
    pendingRows.map(toPayment),
  );
}

/** Comercio de la Amex con gastos sin concepto (misma descripción sin números). */
export type AmexMerchant = {
  /** similarityKey de la descripción: lo que agrupa (y lo que se manda al asignar). */
  key: string;
  /** Descripción más reciente, para enseñarla. */
  label: string;
  count: number;
  total: number;
  lastDate: string;
};

/**
 * Gastos de la Amex sin concepto agrupados por comercio, de más a menos
 * repetidos (decisión de Ricardo, 04/12/2026: poner concepto a todos los de un
 * comercio de una vez). Sin los que vienen de una compra del Súper.
 */
export async function listAmexMerchants(ctx: DataContext): Promise<{ merchants: AmexMerchant[]; expenses: number }> {
  assertOwner(ctx, "casa");
  const supabase = await createClient();
  const rows = await fetchAll((a, b) =>
    supabase
      .from("amex_expenses")
      .select("id, expense_date, concept, amount")
      .eq("wallet", "amex")
      .is("concept_id", null)
      .is("purchase_id", null)
      .order("id")
      .range(a, b),
  );
  const groups = new Map<string, AmexMerchant>();
  for (const r of rows) {
    const description = String(r.concept ?? "");
    const key = similarityKey(description);
    if (!key) continue;
    const date = String(r.expense_date);
    const g = groups.get(key) ?? { key, label: description, count: 0, total: 0, lastDate: date };
    g.count++;
    g.total = round2(g.total + num(r.amount));
    if (date >= g.lastDate) {
      g.lastDate = date;
      g.label = description;
    }
    groups.set(key, g);
  }
  const merchants = [...groups.values()].sort((a, b) => b.count - a.count || b.total - a.total || a.label.localeCompare(b.label, "es"));
  return { merchants, expenses: rows.length };
}

export type QuickAddData = {
  me: Person;
  visibleOwners: DataContext["allowedOwners"];
  methods: PaymentMethod[];
  concepts: PagosConcept[];
  conceptsComplete: boolean;
  history: { description: string; conceptId: string; date: string }[];
};

/** Datos del alta rápida (➕): lo mismo que el formulario de Pagos de la persona. */
export async function getQuickAddData(ctx: DataContext): Promise<QuickAddData> {
  const [methods, { concepts, complete }, history] = await Promise.all([
    paymentMethods(ctx.person),
    listPagosConcepts(ctx),
    suggestionHistory(),
  ]);
  return { me: ctx.person, visibleOwners: ctx.allowedOwners, methods, concepts, conceptsComplete: complete, history };
}

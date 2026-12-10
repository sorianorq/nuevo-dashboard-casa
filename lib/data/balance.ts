import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  MONTHS,
  buildBalanceSheet,
  movementInSection,
  round2,
  type BalanceConcept,
  type BalanceSheet,
  type ConceptKind,
  type Contributions,
  type LinkSource,
  type MonthValues,
} from "@/lib/calc/balance";
import { CONTRIBUTION_CONCEPTS, SECTION_ORDER, type ConceptSection } from "@/lib/labels";
import { OWNER_LABEL, PEOPLE } from "@/lib/balance";
import { assertOwner, type DataContext } from "./session";
import { fetchAll, num } from "./query";
import { getHiddenConcepts } from "./balance-edit";

export type BalanceData = BalanceSheet & {
  year: number;
  /** Comentarios por concepto: doce textos (enero..diciembre) o null. */
  comments: Record<string, (string | null)[]>;
  /** Conceptos que este usuario ha ocultado (siguen sumando). */
  hidden: string[];
  /** Importes manuales del año cuyo concepto no está en el catálogo (no suman). */
  orphanManual: { concept: string; total: number }[];
};

const KINDS: ConceptKind[] = ["manual", "linked", "subtotal"];
const SOURCES: LinkSource[] = ["movimientos", "pagos", "supermercado"];

/**
 * Hoja anual del Balance activo (`ctx.owner`). Reglas en lib/calc/balance.ts.
 *
 * De dónde sale lo real de cada concepto enlazado:
 * - movimientos → `transactions` del Balance con `flow = 'normal'`;
 * - gastos de la Amex y apuntados a mano (`amex_expenses`, sin los que vienen
 *   de una compra del Súper) → suman en su concepto, y el concepto decide el
 *   Balance (decisión de Ricardo, 10/12/2026). Los de la Amex sin concepto
 *   cuentan en Casa, en su concepto «Amex»;
 * - supermercado → `supermarket_purchases` con ese concepto; las compras sin
 *   concepto van a «Compra» de Casa.
 * Las aportaciones a Casa van aparte: ni ingreso en Casa ni gasto de la persona.
 */
export async function getBalance(
  ctx: DataContext,
  year: number,
  monthsElapsed: number,
  opts: { includeArchived?: boolean } = {},
): Promise<BalanceData> {
  assertOwner(ctx, ctx.owner);
  const supabase = await createClient();
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;

  const conceptRows = await fetchAll((a, b) =>
    supabase
      .from("andrea_concepts")
      .select("id, concept, section, kind, parent_id, link_source, sort_order, archived, periodicity, monthly_budget")
      .eq("owner", ctx.owner)
      .order("id")
      .range(a, b),
  );
  const contributionNames = new Set<string>(ctx.owner === "casa" ? Object.values(CONTRIBUTION_CONCEPTS).flat() : []);
  const concepts: BalanceConcept[] = conceptRows.filter((r) => !contributionNames.has(String(r.concept))).map((r) => ({
    id: String(r.id),
    name: String(r.concept),
    section: (SECTION_ORDER.includes(r.section) ? r.section : "gastos") as ConceptSection,
    kind: (KINDS.includes(r.kind) ? r.kind : "manual") as ConceptKind,
    parentId: r.parent_id ? String(r.parent_id) : null,
    linkSource: SOURCES.includes(r.link_source) ? (r.link_source as LinkSource) : null,
    sortOrder: Number.isFinite(Number(r.sort_order)) ? Number(r.sort_order) : 9999,
    archived: Boolean(r.archived),
    // "" = vaciado a propósito: no se recurre a andrea_periodicity (versión anterior).
    periodicity: typeof r.periodicity === "string" ? r.periodicity.trim() : null,
  }));
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const linkedBy = (source: LinkSource) =>
    concepts.filter((c) => c.kind === "linked" && c.linkSource === source).map((c) => c.id);
  const pagosIds = concepts.filter((c) => c.kind === "linked").map((c) => c.id);
  const superIds = linkedBy("supermercado");
  // Compras sin concepto → «Compra» de Casa (especificación funcional, 5.5).
  const defaultSuper = ctx.owner === "casa" && superIds.length === 1 ? superIds[0] : null;

  // Casa: concepto para los gastos de la Amex que aún no tienen ninguno.
  const amexDefault =
    ctx.owner === "casa" ? (concepts.find((c) => c.kind === "linked" && c.name.trim().toLowerCase() === "amex")?.id ?? null) : null;

  const [tx, pagos, compras, manualRows, commentRows, periodicityRows, hidden, amexRows, contributions] = await Promise.all([
    fetchAll((a, b) =>
      supabase
        .from("transactions")
        .select("id, transaction_date, amount, concept_id")
        .eq("owner", ctx.owner)
        .eq("flow", "normal")
        .not("concept_id", "is", null)
        .gte("transaction_date", from)
        .lte("transaction_date", to)
        .order("id")
        .range(a, b),
    ),
    pagosIds.length
      ? fetchAll((a, b) =>
          supabase
            .from("amex_expenses")
            .select("id, expense_date, amount, concept_id")
            .in("concept_id", pagosIds)
            .is("purchase_id", null)
            .gte("expense_date", from)
            .lte("expense_date", to)
            .order("id")
            .range(a, b),
        )
      : Promise.resolve([]),
    superIds.length
      ? fetchAll((a, b) =>
          supabase
            .from("supermarket_purchases")
            .select("id, purchase_date, total, concept_id")
            .gte("purchase_date", from)
            .lte("purchase_date", to)
            .order("id")
            .range(a, b),
        )
      : Promise.resolve([]),
    fetchAll((a, b) =>
      supabase
        .from("andrea_balance")
        .select("id, month, concept, concept_id, amount")
        .eq("owner", ctx.owner)
        .eq("year", year)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase
        .from("andrea_comments")
        .select("id, month, concept, concept_id, comment")
        .eq("owner", ctx.owner)
        .eq("year", year)
        .order("id")
        .range(a, b),
    ),
    // Periodicidad antigua (por nombre): solo si el concepto no tiene la suya.
    fetchAll((a, b) =>
      supabase
        .from("andrea_periodicity")
        .select("id, concept, concept_id, periodicity")
        .eq("owner", ctx.owner)
        .order("id")
        .range(a, b),
    ),
    getHiddenConcepts(ctx),
    amexDefault
      ? fetchAll((a, b) =>
          supabase
            .from("amex_expenses")
            .select("id, expense_date, amount")
            .eq("wallet", "amex")
            .is("purchase_id", null)
            .is("concept_id", null)
            .gte("expense_date", from)
            .lte("expense_date", to)
            .order("id")
            .range(a, b),
        )
      : Promise.resolve([]),
    getContributions(ctx, year, monthsElapsed),
  ]);

  const linked = new Map<string, number[]>();
  const addLinked = (conceptId: string, isoDate: string, value: number) => {
    const month = Number(isoDate.slice(5, 7));
    if (!(month >= 1 && month <= MONTHS)) return;
    const arr = linked.get(conceptId) ?? Array.from({ length: MONTHS }, () => 0);
    arr[month - 1] = round2(arr[month - 1] + value);
    linked.set(conceptId, arr);
  };

  for (const r of tx) {
    const c = byId.get(String(r.concept_id));
    if (c?.kind === "linked" && c.linkSource === "movimientos") {
      addLinked(c.id, String(r.transaction_date), movementInSection(num(r.amount), c.section));
    }
  }
  for (const r of pagos) {
    // amex_expenses.amount es positivo = gasto.
    addLinked(String(r.concept_id), String(r.expense_date), num(r.amount));
  }
  for (const r of amexRows) {
    if (amexDefault) addLinked(amexDefault, String(r.expense_date), num(r.amount));
  }
  for (const r of compras) {
    const id = r.concept_id ? String(r.concept_id) : defaultSuper;
    if (id && superIds.includes(id)) addLinked(id, String(r.purchase_date), num(r.total));
  }

  // Importes manuales y comentarios: por concept_id o, si falta, por nombre.
  const idByName = new Map(concepts.map((c) => [c.name.trim().toLowerCase(), c.id]));
  const conceptIdOf = (r: { concept_id?: unknown; concept?: unknown }) =>
    (r.concept_id && byId.has(String(r.concept_id)) ? String(r.concept_id) : null) ??
    idByName.get(String(r.concept ?? "").trim().toLowerCase()) ??
    null;

  for (const r of periodicityRows) {
    const id = conceptIdOf(r);
    const c = id ? byId.get(id) : undefined;
    if (c && c.periodicity === null && typeof r.periodicity === "string" && r.periodicity.trim()) c.periodicity = r.periodicity.trim();
  }

  const comments: Record<string, (string | null)[]> = {};
  for (const r of commentRows) {
    const id = conceptIdOf(r);
    const month = Number(r.month);
    const text = typeof r.comment === "string" ? r.comment.trim() : "";
    if (!id || !text || !(month >= 1 && month <= MONTHS)) continue;
    comments[id] ??= Array.from({ length: MONTHS }, () => null);
    comments[id][month - 1] = text;
  }
  const manual = new Map<string, MonthValues>();
  const orphans = new Map<string, number>();
  for (const r of manualRows) {
    const month = Number(r.month);
    if (!(month >= 1 && month <= MONTHS)) continue;
    const id = conceptIdOf(r);
    if (!id) {
      const name = String(r.concept ?? "(sin nombre)");
      // Los de las aportaciones cuentan en su línea (getContributions).
      if (contributionNames.has(name.trim())) continue;
      orphans.set(name, round2((orphans.get(name) ?? 0) + num(r.amount)));
      continue;
    }
    const arr = manual.get(id) ?? Array.from({ length: MONTHS }, () => null);
    // Una celda = un importe (como en la versión anterior, el último manda).
    arr[month - 1] = round2(num(r.amount));
    manual.set(id, arr);
  }

  // Presupuesto: importe fijo al mes de cada concepto (script 13), igual todos los meses.
  const budget = new Map<string, MonthValues>();
  for (const r of conceptRows) {
    if (r.kind === "subtotal" || r.monthly_budget === null || r.monthly_budget === undefined) continue;
    const amount = round2(num(r.monthly_budget));
    budget.set(String(r.id), Array.from({ length: MONTHS }, () => amount));
  }

  const sheet = buildBalanceSheet({ concepts, linked, manual, budget, monthsElapsed, includeArchived: opts.includeArchived, contributions });
  return {
    ...sheet,
    year,
    comments,
    hidden: hidden.filter((id) => byId.has(id)),
    orphanManual: [...orphans].map(([concept, total]) => ({ concept, total })),
  };
}

/**
 * Aportaciones a Casa del año, mes a mes: lo que ha entrado en las cuentas de
 * Casa con los conceptos de CONTRIBUTION_CONCEPTS. En Casa, una fila por
 * persona; en una persona, la suya. Siempre se miran en Casa, así la cifra es
 * la misma en los dos sitios.
 */
async function getContributions(ctx: DataContext, year: number, monthsElapsed: number): Promise<Contributions | null> {
  const supabase = await createClient();
  const people = PEOPLE.filter((p) => ctx.owner === "casa" || p === ctx.owner);
  const { data, error } = await supabase
    .from("andrea_concepts")
    .select("id, concept")
    .eq("owner", "casa")
    .in("concept", people.flatMap((p) => [...CONTRIBUTION_CONCEPTS[p]]));
  if (error) throw new Error(`Error de base de datos: ${error.message}`);
  const personOf = new Map(
    (data ?? []).map((c) => [String(c.id), people.find((p) => CONTRIBUTION_CONCEPTS[p].includes(String(c.concept)))!]),
  );
  if (!personOf.size) return null;
  const [rows, manual] = await Promise.all([
    fetchAll((a, b) =>
      supabase
        .from("transactions")
        .select("id, transaction_date, amount, concept_id")
        .eq("owner", "casa")
        .eq("flow", "normal")
        .in("concept_id", [...personOf.keys()])
        .gte("transaction_date", `${year}-01-01`)
        .lte("transaction_date", `${year}-12-31`)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase
        .from("andrea_balance")
        .select("id, month, concept, concept_id, amount")
        .eq("owner", "casa")
        .eq("year", year)
        .order("id")
        .range(a, b),
    ),
  ]);
  const zero = (): MonthValues => Array.from({ length: MONTHS }, (_, i) => (i < monthsElapsed ? 0 : null));
  // Por concepto: lo del banco y, encima, lo escrito a mano (manda, como en el resto de la hoja).
  const byConcept = new Map([...personOf.keys()].map((id) => [id, zero()]));
  const idByName = new Map((data ?? []).map((c) => [String(c.concept).trim().toLowerCase(), String(c.id)]));
  for (const r of rows) {
    const values = byConcept.get(String(r.concept_id))!;
    const i = Number(String(r.transaction_date).slice(5, 7)) - 1;
    values[i] = round2((values[i] ?? 0) + num(r.amount));
  }
  for (const r of manual) {
    const values =
      byConcept.get(String(r.concept_id)) ?? byConcept.get(idByName.get(String(r.concept ?? "").trim().toLowerCase()) ?? "");
    const month = Number(r.month);
    if (values && month >= 1 && month <= MONTHS) values[month - 1] = round2(num(r.amount));
  }
  const byPerson = new Map(people.map((p) => [p, zero()]));
  for (const [id, values] of byConcept) {
    const total = byPerson.get(personOf.get(id)!)!;
    values.forEach((v, i) => {
      if (v !== null) total[i] = round2((total[i] ?? 0) + v);
    });
  }
  const real = zero().map((v, i) => {
    const parts = [...byPerson.values()].map((x) => x[i]);
    return parts.every((x) => x === null) ? v : round2(parts.reduce<number>((s, x) => s + (x ?? 0), 0));
  });
  return ctx.owner === "casa"
    ? { label: "Aportaciones", sign: 1, real, rows: [...byPerson].map(([p, values]) => ({ name: OWNER_LABEL[p], real: values })) }
    : { label: "Aportaciones a Casa", sign: -1, real, rows: [] };
}

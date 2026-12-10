/**
 * Hoja de Balance (fase 2): reglas de cálculo puras, sin acceso a datos.
 *
 * - Importes en positivo dentro de cada bloque (como en la versión anterior):
 *   un gasto de 50 € es 50 en Gastos; una devolución lo reduce.
 * - Concepto enlazado: real = suma de su origen (`link_source`), salvo que la
 *   celda tenga un importe escrito a mano en `andrea_balance`, que manda.
 * - Concepto manual: real = importe escrito a mano (0 si no hay, en meses ya
 *   empezados). Lo escrito a mano cuenta también en meses futuros.
 * - Subtotal: suma de sus hijos (real y presupuesto).
 * - Total de bloque: suma de las filas de primer nivel. Resultado =
 *   Ingresos − Gastos − Inversión, más las aportaciones en Casa (en una
 *   persona, menos).
 * - Desvío = real − presupuesto, solo donde hay presupuesto y el mes ya ha
 *   empezado; un bloque o el resultado suman los desvíos de sus filas.
 */
import { SECTION_ORDER, type ConceptSection } from "@/lib/labels";

export const MONTHS = 12;

export type ConceptKind = "manual" | "linked" | "subtotal";
export type LinkSource = "movimientos" | "pagos" | "supermercado";

export type BalanceConcept = {
  id: string;
  name: string;
  section: ConceptSection;
  kind: ConceptKind;
  parentId: string | null;
  linkSource: LinkSource | null;
  sortOrder: number;
  archived: boolean;
  periodicity: string | null;
};

/** Doce valores (enero..diciembre); null = sin dato. */
export type MonthValues = (number | null)[];

export type BalanceInput = {
  concepts: BalanceConcept[];
  /** Suma del origen de cada concepto enlazado, ya en positivo por bloque. */
  linked: Map<string, number[]>;
  /** Importes escritos a mano (andrea_balance). */
  manual: Map<string, MonthValues>;
  /** Presupuesto (monthly_budgets). */
  budget: Map<string, MonthValues>;
  /** Meses del año ya empezados (1..12); los posteriores no tienen real ni desvío. */
  monthsElapsed: number;
  /** Incluir los archivados aunque no tengan importes en el año (para recuperarlos). */
  includeArchived?: boolean;
  contributions?: Contributions | null;
};

export type BalanceRow = {
  id: string;
  name: string;
  section: ConceptSection;
  periodicity: string | null;
  kind: ConceptKind;
  linkSource: LinkSource | null;
  parentId: string | null;
  depth: 0 | 1;
  archived: boolean;
  real: MonthValues;
  /** true en las celdas cuyo real es un importe escrito a mano sobre un enlazado. */
  manualOverride: boolean[];
  /** Suma del origen (solo enlazados, meses empezados), aunque haya importe a mano. */
  automatic: MonthValues;
  /** Lo escrito a mano en cada celda. */
  manual: MonthValues;
  budget: MonthValues;
  deviation: MonthValues;
  children: BalanceRow[];
};

export type BalanceTotals = { real: MonthValues; budget: MonthValues; deviation: MonthValues };

export type BalanceBlock = { section: ConceptSection; rows: BalanceRow[]; total: BalanceTotals };

/**
 * Aportaciones a Casa: ni ingreso ni gasto. En Casa suman al resultado (lo que
 * ha entrado de cada persona); en una persona, restan (lo que ha puesto).
 */
export type Contributions = { label: string; sign: 1 | -1; rows: { name: string; real: MonthValues }[]; real: MonthValues };

export type BalanceSheet = {
  blocks: BalanceBlock[];
  contributions: Contributions | null;
  result: BalanceTotals;
  monthsElapsed: number;
};

const empty = (): MonthValues => Array.from({ length: MONTHS }, () => null);

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Suma celda a celda; null + null = null. */
function addValues(a: MonthValues, b: MonthValues): MonthValues {
  return a.map((x, i) => {
    const y = b[i];
    if (x === null && y === null) return null;
    return round2((x ?? 0) + (y ?? 0));
  });
}

function sumValues(list: MonthValues[]): MonthValues {
  return list.reduce(addValues, empty());
}

/** Total del año de una fila de valores (null si no hay ningún dato). */
export function yearTotal(values: MonthValues): number | null {
  return values.some((v) => v !== null) ? round2(values.reduce<number>((s, v) => s + (v ?? 0), 0)) : null;
}

function deviationOf(real: MonthValues, budget: MonthValues, monthsElapsed: number): MonthValues {
  return real.map((r, i) => (i < monthsElapsed && budget[i] !== null ? round2((r ?? 0) - (budget[i] as number)) : null));
}

function leafRow(c: BalanceConcept, input: BalanceInput): BalanceRow {
  const manual = input.manual.get(c.id) ?? empty();
  const linked = input.linked.get(c.id);
  const budget = input.budget.get(c.id) ?? empty();
  const real: MonthValues = empty();
  const manualOverride = Array.from({ length: MONTHS }, () => false);
  for (let i = 0; i < MONTHS; i++) {
    const elapsed = i < input.monthsElapsed;
    // Lo escrito a mano cuenta en cualquier mes (también futuros, como en la
    // versión anterior); lo automático, solo en meses ya empezados.
    if (manual[i] !== null) {
      real[i] = manual[i];
      manualOverride[i] = c.kind === "linked";
    } else if (elapsed) {
      real[i] = c.kind === "linked" ? round2(linked?.[i] ?? 0) : 0;
    }
  }
  return {
    id: c.id,
    name: c.name,
    section: c.section,
    periodicity: c.periodicity,
    kind: c.kind,
    linkSource: c.linkSource,
    parentId: c.parentId,
    depth: 0,
    archived: c.archived,
    real,
    manualOverride,
    automatic: real.map((_, i) => (c.kind === "linked" && i < input.monthsElapsed ? round2(linked?.[i] ?? 0) : null)),
    manual,
    budget,
    deviation: deviationOf(real, budget, input.monthsElapsed),
    children: [],
  };
}

function hasData(row: BalanceRow) {
  return [...row.real, ...row.budget].some((v) => v !== null && v !== 0);
}

const byOrder = (a: BalanceConcept, b: BalanceConcept) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "es");

/** Construye la hoja anual de un Balance. */
export function buildBalanceSheet(input: BalanceInput): BalanceSheet {
  const keep = (r: BalanceRow) => !r.archived || input.includeArchived || hasData(r);
  const ids = new Set(input.concepts.map((c) => c.id));
  const subtotalIds = new Set(input.concepts.filter((c) => c.kind === "subtotal").map((c) => c.id));
  // Un hijo cuyo padre no existe (o no es subtotal) se muestra en primer nivel.
  const parentOf = (c: BalanceConcept) => (c.parentId && ids.has(c.parentId) && subtotalIds.has(c.parentId) ? c.parentId : null);

  const blocks: BalanceBlock[] = SECTION_ORDER.map((section) => {
    const concepts = input.concepts.filter((c) => c.section === section).sort(byOrder);
    const rows: BalanceRow[] = [];
    for (const c of concepts.filter((x) => parentOf(x) === null)) {
      if (c.kind === "subtotal") {
        const children = concepts
          .filter((x) => parentOf(x) === c.id && x.kind !== "subtotal")
          .map((x) => ({ ...leafRow(x, input), depth: 1 as const }))
          .filter(keep);
        const real = sumValues(children.map((r) => r.real));
        const budget = sumValues(children.map((r) => r.budget));
        const row: BalanceRow = {
          id: c.id,
          name: c.name,
          section: c.section,
          periodicity: c.periodicity,
          kind: "subtotal",
          linkSource: null,
          parentId: null,
          depth: 0,
          archived: c.archived,
          real,
          manualOverride: Array.from({ length: MONTHS }, () => false),
          automatic: empty(),
          manual: empty(),
          budget,
          deviation: sumValues(children.map((r) => r.deviation)),
          children,
        };
        if (keep(row)) rows.push(row);
      } else {
        const row = leafRow(c, input);
        if (keep(row)) rows.push(row);
      }
    }
    const total: BalanceTotals = {
      real: sumValues(rows.map((r) => r.real)),
      budget: sumValues(rows.map((r) => r.budget)),
      deviation: sumValues(rows.map((r) => r.deviation)),
    };
    return { section, rows, total };
  });


  const contributions = input.contributions ?? null;
  return { blocks, contributions, result: resultOf(blocks, contributions), monthsElapsed: input.monthsElapsed };
}

/** Resultado = ingresos − gastos − inversión ± aportaciones a Casa (solo en lo real). */
function resultOf(blocks: BalanceBlock[], contributions: Contributions | null): BalanceTotals {
  const [ing, gas, aho] = blocks.map((b) => b.total);
  const combine = (key: keyof BalanceTotals) =>
    ing[key].map((x, i) => {
      const extra = key === "real" && contributions ? contributions.real[i] : null;
      const parts = [x, gas[key][i], aho[key][i], extra];
      if (parts.every((p) => p === null)) return null;
      return round2((x ?? 0) - (gas[key][i] ?? 0) - (aho[key][i] ?? 0) + (extra ?? 0) * (contributions?.sign ?? 1));
    });
  return { real: combine("real"), budget: combine("budget"), deviation: combine("deviation") };
}

/**
 * Importe de un movimiento del banco en el signo del bloque: en Ingresos
 * cuenta tal cual; en Gastos y Ahorro, un cargo (negativo) suma en positivo.
 */
export function movementInSection(amount: number, section: ConceptSection): number {
  return section === "ingresos" ? amount : -amount;
}

/**
 * Vuelve a calcular subtotales, totales de bloque, desvíos y resultado a
 * partir de las filas de concepto (para ver al momento lo que se escribe en
 * el modo manual, antes de que llegue la hoja guardada).
 */
export function recalcSheet(sheet: BalanceSheet): BalanceSheet {
  const leaf = (r: BalanceRow): BalanceRow => ({ ...r, deviation: deviationOf(r.real, r.budget, sheet.monthsElapsed) });
  const blocks = sheet.blocks.map((b) => {
    const rows = b.rows.map((r) => {
      if (r.kind !== "subtotal") return leaf(r);
      const children = r.children.map(leaf);
      return {
        ...r,
        children,
        real: sumValues(children.map((c) => c.real)),
        budget: sumValues(children.map((c) => c.budget)),
        deviation: sumValues(children.map((c) => c.deviation)),
      };
    });
    const total: BalanceTotals = {
      real: sumValues(rows.map((r) => r.real)),
      budget: sumValues(rows.map((r) => r.budget)),
      deviation: sumValues(rows.map((r) => r.deviation)),
    };
    return { ...b, rows, total };
  });
  return { ...sheet, blocks, result: resultOf(blocks, sheet.contributions) };
}

/**
 * Hoja con celdas cambiadas a mano (modo manual). `real`: importe escrito
 * (null = quitarlo: vuelve el automático, o 0 en un concepto manual ya
 * empezado); `budget`: partida del mes (null = sin partida).
 */
export function applyCellEdits(
  sheet: BalanceSheet,
  edits: { rowId: string; month: number; field: "real" | "budget"; value: number | null }[],
): BalanceSheet {
  if (!edits.length) return sheet;
  const patch = (r: BalanceRow): BalanceRow => {
    const mine = edits.filter((e) => e.rowId === r.id);
    if (!mine.length) return r;
    const real = [...r.real];
    const budget = [...r.budget];
    const manualOverride = [...r.manualOverride];
    for (const e of mine) {
      // Presupuesto fijo: cambiarlo en un mes lo cambia en todos.
      if (e.field === "budget") budget.fill(e.value);
      else if (e.value !== null) {
        real[e.month] = e.value;
        manualOverride[e.month] = r.kind === "linked";
      } else {
        real[e.month] = r.kind === "linked" ? r.automatic[e.month] : e.month < sheet.monthsElapsed ? 0 : null;
        manualOverride[e.month] = false;
      }
    }
    return { ...r, real, budget, manualOverride };
  };
  return recalcSheet({
    ...sheet,
    blocks: sheet.blocks.map((b) => ({ ...b, rows: b.rows.map((r) => ({ ...patch(r), children: r.children.map(patch) })) })),
  });
}

export type RowMove = { rowId: string; parentId: string | null; beforeId: string | null };

/**
 * Hoja con una fila recolocada (arrastrar y soltar), mientras se guarda: se
 * quita de donde estaba y se pone delante de `beforeId` (o al final) dentro de
 * `parentId`. Si cambia de grupo, se recalculan los dos subtotales.
 */
export function applyRowMove(sheet: BalanceSheet, move: RowMove | null): BalanceSheet {
  if (!move) return sheet;
  const block = sheet.blocks.find((b) => b.rows.some((r) => r.id === move.rowId || r.children.some((c) => c.id === move.rowId)));
  if (!block) return sheet;
  let moving: BalanceRow | null = null;
  const take = (list: BalanceRow[]) =>
    list.filter((r) => {
      if (r.id !== move.rowId) return true;
      moving = r;
      return false;
    });
  const insert = (list: BalanceRow[], row: BalanceRow) => {
    const i = move.beforeId ? list.findIndex((r) => r.id === move.beforeId) : -1;
    return i < 0 ? [...list, row] : [...list.slice(0, i), row, ...list.slice(i)];
  };
  const regroup = (r: BalanceRow, children: BalanceRow[]): BalanceRow =>
    children === r.children
      ? r
      : {
          ...r,
          children,
          real: sumValues(children.map((c) => c.real)),
          budget: sumValues(children.map((c) => c.budget)),
          deviation: sumValues(children.map((c) => c.deviation)),
        };

  let rows = take(block.rows).map((r) => {
    if (r.kind !== "subtotal") return r;
    const kids = take(r.children);
    return regroup(r, kids.length === r.children.length ? r.children : kids);
  });
  const row = moving as BalanceRow | null;
  if (!row) return sheet;
  if (move.parentId) {
    if (row.kind === "subtotal") return sheet;
    const child = { ...row, depth: 1 as const, parentId: move.parentId };
    rows = rows.map((r) => (r.id === move.parentId ? regroup(r, insert(r.children, child)) : r));
  } else {
    rows = insert(rows, { ...row, depth: 0, parentId: null });
  }
  return { ...sheet, blocks: sheet.blocks.map((b) => (b === block ? { ...b, rows } : b)) };
}

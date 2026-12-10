/**
 * Cifras de Supermercado (especificación, apartado 6). Funciones puras:
 * reciben filas ya filtradas por lib/data/ y no acceden a la base de datos.
 */
import {
  addMonths,
  compareYm,
  daysInMonth,
  monthEnd,
  monthsEndingAt,
  ymKey,
  ymOf,
  type YearMonth,
} from "@/lib/months";

export type PurchaseRow = { purchase_date: string; total: number };

export type SupermarketSummary = {
  spent: number;
  /** Gasto comparable del mes anterior (ver regla) y hasta qué fecha se cuenta. */
  previousComparable: number;
  previousCutoff: string;
  /** spent / previousComparable − 1; null si el mes anterior es 0. */
  vsPrevious: number | null;
  /** Media de los 12 meses cerrados anteriores (proporcional en mes en curso). */
  reference: number | null;
  monthsInAverage: number;
  deviation: number | null;
  deviationRatio: number | null;
  /** Totales de los 12 meses que terminan en el mes elegido. */
  spark: { ym: YearMonth; total: number }[];
  isCurrentMonth: boolean;
};

/**
 * Supermercado:
 * - % vs mes anterior. Mes en curso: del día 1 a hoy frente al mes anterior
 *   del día 1 hasta la primera fecha de compra igual o posterior al día de hoy
 *   (si no hay, mes completo). Mes cerrado: completo frente a completo.
 * - Desvío frente a la media de los 12 meses cerrados anteriores; en mes en
 *   curso, frente a la media proporcional a los días transcurridos.
 *   Solo cuentan los meses desde la primera compra registrada, para que un
 *   historial más corto de 12 meses no rebaje la media con ceros.
 */
export function supermarketSummary(
  purchases: PurchaseRow[],
  ym: YearMonth,
  today: string,
  firstPurchaseDate: string | null,
): SupermarketSummary {
  const isCurrentMonth = compareYm(ym, ymOf(today)) === 0;
  const key = ymKey(ym);
  const prev = addMonths(ym, -1);
  const prevKey = ymKey(prev);

  const byMonth = new Map<string, number>();
  for (const p of purchases) {
    const k = p.purchase_date.slice(0, 7);
    byMonth.set(k, (byMonth.get(k) ?? 0) + p.total);
  }

  const spent = round2(
    purchases
      .filter((p) => p.purchase_date.startsWith(key) && (!isCurrentMonth || p.purchase_date <= today))
      .reduce((s, p) => s + p.total, 0),
  );

  let previousCutoff = monthEnd(prev);
  if (isCurrentMonth) {
    const todayDay = Number(today.slice(8, 10));
    const candidate = purchases
      .filter((p) => p.purchase_date.startsWith(prevKey) && Number(p.purchase_date.slice(8, 10)) >= todayDay)
      .map((p) => p.purchase_date)
      .sort()[0];
    if (candidate) previousCutoff = candidate;
  }
  const previousComparable = round2(
    purchases
      .filter((p) => p.purchase_date.startsWith(prevKey) && p.purchase_date <= previousCutoff)
      .reduce((s, p) => s + p.total, 0),
  );
  const vsPrevious = previousComparable > 0 ? spent / previousComparable - 1 : null;

  const closed = monthsEndingAt(prev, 12).filter(
    (m) => firstPurchaseDate !== null && monthEnd(m) >= firstPurchaseDate,
  );
  let reference: number | null = null;
  if (closed.length > 0) {
    const avg = closed.reduce((s, m) => s + (byMonth.get(ymKey(m)) ?? 0), 0) / closed.length;
    const factor = isCurrentMonth ? Number(today.slice(8, 10)) / daysInMonth(ym) : 1;
    reference = round2(avg * factor);
  }
  const deviation = reference === null ? null : round2(spent - reference);
  const deviationRatio = reference && reference > 0 ? spent / reference - 1 : null;

  const spark = monthsEndingAt(ym, 12).map((m) => ({
    ym: m,
    total: round2(
      compareYm(m, ym) === 0 ? spent : (byMonth.get(ymKey(m)) ?? 0),
    ),
  }));

  return {
    spent,
    previousComparable,
    previousCutoff,
    vsPrevious,
    reference,
    monthsInAverage: closed.length,
    deviation,
    deviationRatio,
    spark,
    isCurrentMonth,
  };
}

/** Redondeo a céntimos para evitar arrastres de coma flotante. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

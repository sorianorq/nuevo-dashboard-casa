import type { Payment } from "@/lib/calc/pagos";
import type { SumanzaRecord } from "./sumanza";

/**
 * Lista de la Amex «en directo» (decisión de Ricardo, 02/12/2026): los
 * movimientos del mes salen de Sumanza y cada cargo se enlaza con su gasto
 * guardado en la app (concepto, pendiente, traspasos). Funciones puras.
 */

/** Movimiento de una tarjeta tal como se manda a la pantalla. */
export type LiveMovement = {
  id: string;
  date: string;
  /** Positivo = cargo (gasto); negativo = abono (recibo mensual, devolución). */
  amount: number;
  description: string;
  /** «Andrea ····1020». */
  card: string;
  /** Titular en minúsculas si es andrea o ricardo. */
  holder: "andrea" | "ricardo" | null;
  /** Últimos 4 dígitos de la tarjeta. */
  last4: string | null;
  /** El registro de Sumanza tal cual. */
  record: SumanzaRecord;
};

export type AmexLive =
  | {
      ok: true;
      movements: LiveMovement[];
      updatedAt: string | null;
      /** Gastos de la app de los 3 días antes y después del mes: solo para enlazar. */
      edge: Payment[];
    }
  | { ok: false; error: string };

export type LiveRow =
  | { kind: "linked"; movement: LiveMovement; payment: Payment }
  /** Cargo de Sumanza que no está en la app. */
  | { kind: "missing"; movement: LiveMovement }
  /** Abono (recibo mensual o devolución): solo informativo. */
  | { kind: "credit"; movement: LiveMovement }
  /** Gasto de la app sin movimiento en Sumanza (apuntado a mano, aún no cargado…). */
  | { kind: "app"; payment: Payment };

const MATCH_DAYS = 3;
const DAY = 86_400_000;

/**
 * Enlaza movimientos y gastos: primero por el id guardado al importarlo
 * (`sz:<uuid>`); si no, mismo importe a ±3 días (el más cercano), una sola vez
 * cada gasto. Las mismas reglas que la importación diaria.
 */
export function linkAmex(movements: LiveMovement[], monthPayments: Payment[], edge: Payment[] = []): LiveRow[] {
  const rows: LiveRow[] = [];
  const inMonth = new Set(monthPayments.map((p) => p.id));
  const payments = [...monthPayments, ...edge.filter((p) => !inMonth.has(p.id))];
  const used = new Set<string>();
  const byId = new Map(payments.filter((p) => p.sumanzaId).map((p) => [p.sumanzaId!, p]));
  const liveIds = new Set(movements.map((m) => m.id));
  const pending: LiveMovement[] = [];

  for (const m of movements) {
    if (m.amount <= 0) {
      rows.push({ kind: "credit", movement: m });
      continue;
    }
    const p = byId.get(m.id);
    if (p) {
      used.add(p.id);
      rows.push({ kind: "linked", movement: m, payment: p });
    } else pending.push(m);
  }

  for (const m of [...pending].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const t = Date.parse(m.date);
    const match = payments
      .filter(
        (p) =>
          !used.has(p.id) &&
          // Un gasto traído de otro movimiento que sí está en la lista no se reutiliza.
          !(p.sumanzaId && liveIds.has(p.sumanzaId)) &&
          Math.abs(p.amount - m.amount) < 0.005 &&
          Math.abs(Date.parse(p.date) - t) <= MATCH_DAYS * DAY,
      )
      .sort((a, b) => Math.abs(Date.parse(a.date) - t) - Math.abs(Date.parse(b.date) - t))[0];
    if (match) {
      used.add(match.id);
      rows.push({ kind: "linked", movement: m, payment: match });
    } else rows.push({ kind: "missing", movement: m });
  }

  for (const p of monthPayments) if (!used.has(p.id)) rows.push({ kind: "app", payment: p });

  const dateOf = (r: LiveRow) => (r.kind === "app" ? r.payment.date : r.movement.date);
  const textOf = (r: LiveRow) => (r.kind === "app" ? r.payment.description : r.movement.description);
  return rows.sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || textOf(a).localeCompare(textOf(b), "es"));
}

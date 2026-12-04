import "server-only";
import type { PaidBy } from "@/lib/calc/pagos";
import { addAmexExpenses, amexExpensesBetween, amexHashesPresent, userIdByEmail, type NewAmexExpense } from "@/lib/data";
import { cardMovementsSince, type CardMovement } from "./sumanza";

/**
 * Importación de la Amex desde Sumanza (decisiones de Ricardo, 02/12/2026):
 *  - cada día trae los cargos de las tarjetas de los últimos N días;
 *  - solo añade lo que falta: un movimiento ya traído (mismo `sz:<uuid>`) o
 *    con un gasto Amex del mismo importe a ±3 días (apuntado a mano, compra del
 *    Súper con Amex…) no se añade; nunca se cambia nada de lo que ya hay;
 *  - se guarda pendiente de traspaso y pagado por el titular, con concepto solo
 *    si el historial lo deja claro (amexAutoConcept, 04/12/2026);
 *  - los abonos no se guardan: el recibo mensual («RECIBO ENVIADO A SU BANCO»)
 *    ya está en el banco y las devoluciones se avisan para apuntarlas a mano.
 */

const MATCH_DAYS = 3;
/**
 * Primer día que se trae solo (decisión de Ricardo, 02/12/2026): hasta
 * noviembre los cargos se apuntaban a mano, a veces juntos o redondeados, y
 * saldrían repetidos. Noviembre se añadió una vez, revisado a mano.
 */
const START = "2026-12-01";
const DAY = 86_400_000;

export type AmexImportResult = {
  found: number;
  added: number;
  /** Cuántos de los añadidos llevan concepto puesto solo. */
  withConcept: number;
  already: number;
  /** Abonos que no son el recibo mensual (devoluciones): se apuntan a mano. */
  refunds: { date: string; amount: number; description: string }[];
  skipped: string[];
};

const isoDaysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString().slice(0, 10);
const shift = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

function paidByOf(m: CardMovement): PaidBy {
  const first = (m.holder ?? "").trim().split(/\s+/)[0]?.toLowerCase();
  return first === "andrea" || first === "ricardo" ? first : "otros";
}

const isMonthlyPayment = (m: CardMovement) => /RECIBO ENVIADO/i.test(m.description);

export async function importAmexFromSumanza(days: number): Promise<AmexImportResult> {
  const ownerEmail = process.env.SUMANZA_USER_EMAIL || process.env.GMAIL_IMAP_USER || "";
  const userId = await userIdByEmail(ownerEmail);
  if (!userId) throw new Error("No se encuentra el usuario de la app (SUMANZA_USER_EMAIL o GMAIL_IMAP_USER).");

  const from = [isoDaysAgo(days), START].sort().at(-1)!;
  const movements = await cardMovementsSince(from);
  const result: AmexImportResult = { found: movements.length, added: 0, withConcept: 0, already: 0, refunds: [], skipped: [] };

  const charges: CardMovement[] = [];
  for (const m of movements) {
    if (m.amount < 0) {
      if (m.currency !== "EUR") result.skipped.push(`${m.date} ${m.amount} ${m.currency}: moneda distinta del euro`);
      else charges.push(m);
    } else if (m.amount > 0 && !isMonthlyPayment(m)) {
      result.refunds.push({ date: m.date, amount: m.amount, description: m.description });
    }
  }

  const hashOf = (m: CardMovement) => `sz:${m.id}`;
  const present = await amexHashesPresent(charges.map(hashOf));
  const pool = (await amexExpensesBetween(shift(from, -MATCH_DAYS), shift(isoDaysAgo(0), MATCH_DAYS))).filter(
    // Las filas ya traídas de Sumanza se emparejan por su identificador, no por importe.
    (r) => !r.hash?.startsWith("sz:"),
  );
  const used = new Set<string>();
  const toAdd: NewAmexExpense[] = [];

  // De más antiguo a más reciente, para emparejar de forma estable.
  for (const m of [...charges].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    if (present.has(hashOf(m))) {
      result.already++;
      continue;
    }
    const amount = Math.round(-m.amount * 100) / 100;
    const t = Date.parse(m.date);
    const match = pool
      .filter((r) => !used.has(r.id) && Math.abs(r.amount - amount) < 0.005 && Math.abs(Date.parse(r.date) - t) <= MATCH_DAYS * DAY)
      .sort((a, b) => Math.abs(Date.parse(a.date) - t) - Math.abs(Date.parse(b.date) - t))[0];
    if (match) {
      used.add(match.id);
      result.already++;
      continue;
    }
    toAdd.push({
      date: m.date,
      description: (m.description || "Amex").slice(0, 120),
      amount,
      paidBy: paidByOf(m),
      hash: hashOf(m),
    });
  }

  const saved = await addAmexExpenses(userId, toAdd);
  result.added = saved.added;
  result.withConcept = saved.withConcept;
  return result;
}

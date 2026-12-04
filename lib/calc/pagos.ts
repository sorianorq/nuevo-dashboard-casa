/**
 * Pagos (fase 4): tipos y reglas puras, válidas en servidor y navegador.
 * Tabla `amex_expenses`: `wallet = 'amex'` → American Express (compartida);
 * `wallet = andrea | ricardo` → Pagos personales de esa persona.
 */
import { OWNER_LABEL, type Owner, type Person } from "@/lib/balance";

/** Quién pagó. «otros» solo existe en gastos antiguos (decisión de Ricardo, 18/11/2026). */
export type PaidBy = Person | "otros";

export const PAID_BY_LABEL: Record<PaidBy, string> = { andrea: "Andrea", ricardo: "Ricardo", otros: "Otros" };

export function isPaidBy(v: unknown): v is PaidBy {
  return v === "andrea" || v === "ricardo" || v === "otros";
}

/** Concepto de Pagos de un Balance (enlazado con origen Pagos). */
export type PagosConcept = { id: string; owner: Owner; name: string; archived: boolean; sortOrder: number };

export type Payment = {
  id: string;
  date: string;
  description: string;
  amount: number;
  paidBy: PaidBy | null;
  pending: boolean;
  comment: string | null;
  conceptId: string | null;
  /** Compra de Supermercado de la que sale (se edita desde Supermercado). */
  purchaseId: string | null;
  wallet: string;
  paymentMethodId: string | null;
  /** Id del movimiento de Sumanza del que se trajo (Amex), si viene de allí. */
  sumanzaId?: string | null;
};

export type PaymentMethodKind = "tarjeta" | "efectivo" | "otro";
export const PAYMENT_METHOD_KINDS: PaymentMethodKind[] = ["tarjeta", "efectivo", "otro"];
export const PAYMENT_METHOD_KIND_LABEL: Record<PaymentMethodKind, string> = { tarjeta: "Tarjeta", efectivo: "Efectivo", otro: "Otro" };

/** Medio de pago de una persona (`payment_methods`). */
export type PaymentMethod = { id: string; name: string; kind: PaymentMethodKind; archived: boolean };

export type ConceptRef = { owner: Owner; name: string };

/** Nombre de «Otros gastos» (el concepto por defecto de cada Balance). */
export const OTHERS_NAME = "Otros gastos";
export const isOthersName = (name: string) => name.trim().toLowerCase() === OTHERS_NAME.toLowerCase();

/** «Ocio» si el concepto es del Balance de quien pagó; si no, «Casa › Ocio». */
export function conceptLabel(ref: ConceptRef | undefined, paidBy: PaidBy | null): string {
  if (!ref) return "Sin concepto";
  return ref.owner === paidBy ? ref.name : `${OWNER_LABEL[ref.owner]} › ${ref.name}`;
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Balance de un gasto apuntado a mano: el de su concepto; sin concepto, el de
 * quien pagó. Las compras del Súper y los antiguos «otros», Casa.
 */
export function balanceOf(p: Payment, refs: Record<string, ConceptRef>): Owner {
  const ref = p.conceptId ? refs[p.conceptId] : undefined;
  if (ref) return ref.owner;
  if (p.purchaseId || p.paidBy === null || p.paidBy === "otros") return "casa";
  return p.paidBy;
}

// --- Amex: quién paga y periodo (decisiones de Ricardo, 23/11/2026) ----------

/**
 * Quién paga un gasto de la Amex: Ricardo o Andrea (lo traspasan desde su
 * cuenta a la de Casa, donde se carga la Amex) o Casa (sin traspaso; en la base
 * de datos, `paid_by = 'otros'`).
 */
export type AmexPayer = Owner;
export function amexPayer(p: Pick<Payment, "paidBy">): AmexPayer {
  return p.paidBy === "andrea" || p.paidBy === "ricardo" ? p.paidBy : "casa";
}

/** Día de corte del extracto de la Amex: el periodo va del 27 al 26 y se cobra hacia el 2. */
export const AMEX_CUTOFF_DAY = 26;

/** Periodo de la Amex que cierra el día de corte del mes `ym`: del 27 del mes anterior al 26. */
export function amexPeriod(ym: { year: number; month: number }): { from: string; to: string } {
  const prev = ym.month === 1 ? { year: ym.year - 1, month: 12 } : { year: ym.year, month: ym.month - 1 };
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    from: `${prev.year}-${pad(prev.month)}-${pad(AMEX_CUTOFF_DAY + 1)}`,
    to: `${ym.year}-${pad(ym.month)}-${pad(AMEX_CUTOFF_DAY)}`,
  };
}

/** Periodo de la Amex en el que cae una fecha (el que cierra ese mes o el siguiente). */
export function amexPeriodOf(isoDate: string): { year: number; month: number } {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (d <= AMEX_CUTOFF_DAY) return { year: y, month: m };
  return m === 12 ? { year: y + 1, month: 1 } : { year: y, month: m + 1 };
}

export type AmexPersonCycle = { total: number; transferred: number; pending: number };
/** Cuadre de un periodo: por persona, total / traspasado / pendiente; y lo de Casa. */
export function amexCycle(rows: Payment[]): { ricardo: AmexPersonCycle; andrea: AmexPersonCycle; casa: number; total: number } {
  const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  const person = (who: "ricardo" | "andrea"): AmexPersonCycle => {
    const mine = rows.filter((p) => amexPayer(p) === who);
    const total = r2(mine.reduce((s, p) => s + p.amount, 0));
    const pending = r2(mine.filter((p) => p.pending).reduce((s, p) => s + p.amount, 0));
    return { total, transferred: r2(total - pending), pending };
  };
  return {
    ricardo: person("ricardo"),
    andrea: person("andrea"),
    casa: r2(rows.filter((p) => amexPayer(p) === "casa").reduce((s, p) => s + p.amount, 0)),
    total: r2(rows.reduce((s, p) => s + p.amount, 0)),
  };
}

// --- Casar traspasos con gastos de la Amex (decisión de Ricardo, 04/12/2026) ---

/** Traspaso de una persona a Casa («Traspaso Ricardo» / «Traspaso Andrea»). */
export type TransferIn = { id: string; date: string; amount: number; person: "ricardo" | "andrea" };
export type TransferProposal = { transfer: TransferIn; expenses: Payment[] };

/** Gastos que se miran por traspaso: de hasta 45 días antes a 3 días después. */
const MATCH_DAYS_BEFORE = 45;
const MATCH_DAYS_AFTER = 3;
/** Como mucho, cuántos gastos puede cubrir un traspaso y entre cuántos se busca. */
const MATCH_MAX_ITEMS = 3;
const MATCH_MAX_CANDIDATES = 25;

const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000);
const cents = (v: number) => Math.round(v * 100);

/**
 * Propone, para cada traspaso, los gastos de la Amex pendientes de traspaso de
 * esa persona que suman exactamente su importe: uno solo o, si no, hasta 3
 * (los menos posibles y los más cercanos en fecha). Cada gasto entra en una
 * sola propuesta; los traspasos se miran del más antiguo al más reciente. Si
 * no hay una suma exacta, no se propone nada (los traspasos también cubren
 * otras cosas, como recibos).
 */
export function matchTransfers(transfers: TransferIn[], pending: Payment[]): TransferProposal[] {
  const used = new Set<string>();
  const out: TransferProposal[] = [];
  for (const t of [...transfers].sort((a, b) => a.date.localeCompare(b.date))) {
    const target = cents(t.amount);
    if (target <= 0) continue;
    const day = dayNumber(t.date);
    const pool = pending
      .filter((p) => !used.has(p.id) && amexPayer(p) === t.person && p.pending)
      .filter((p) => {
        const d = dayNumber(p.date);
        return d >= day - MATCH_DAYS_BEFORE && d <= day + MATCH_DAYS_AFTER;
      })
      .sort((a, b) => Math.abs(dayNumber(a.date) - day) - Math.abs(dayNumber(b.date) - day))
      .slice(0, MATCH_MAX_CANDIDATES);

    let best: Payment[] | null = null;
    let bestScore = Infinity;
    const score = (list: Payment[]) => list.reduce((s, p) => s + Math.abs(dayNumber(p.date) - day), 0);
    for (let size = 1; size <= MATCH_MAX_ITEMS && !best; size++) {
      const pick: Payment[] = [];
      const walk = (start: number, sum: number) => {
        if (pick.length === size) {
          if (sum === target) {
            const s = score(pick);
            if (s < bestScore) {
              bestScore = s;
              best = [...pick];
            }
          }
          return;
        }
        for (let i = start; i < pool.length; i++) {
          const next = sum + cents(pool[i].amount);
          if (next > target) continue;
          pick.push(pool[i]);
          walk(i + 1, next);
          pick.pop();
        }
      };
      walk(0, 0);
    }
    if (best) {
      for (const p of best as Payment[]) used.add(p.id);
      out.push({ transfer: t, expenses: (best as Payment[]).sort((a, b) => a.date.localeCompare(b.date)) });
    }
  }
  return out;
}

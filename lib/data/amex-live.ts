import "server-only";
import { unstable_rethrow } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { monthEnd, monthStart, type YearMonth } from "@/lib/months";
import type { PaidBy } from "@/lib/calc/pagos";
import type { AmexLive, LiveMovement } from "@/lib/amex/link";
import { cardMovement, cardMovementsBetween, listCards, sumanzaConfigured, type CardMovement } from "@/lib/amex/sumanza";
import { getDataContext } from "./session";
import { toPayment } from "./pagos";
import { amexAutoConcept } from "./amex-import";

export type AmexOwed =
  | { ok: true; amount: number; updatedAt: string | null; cards: number }
  | { ok: false; error: string };

/**
 * Lo que se debe ahora en la Amex (Movimientos › Casa): la suma de la deuda de
 * cada tarjeta tal como la da Amex a Sumanza (liability_value), sin calcularla
 * con los gastos apuntados. Va con la hora de la última actualización de
 * Sumanza, que puede ir algún día por detrás.
 */
export async function getAmexOwed(): Promise<AmexOwed> {
  await getDataContext();
  if (!sumanzaConfigured()) return { ok: false, error: "Falta la clave de Sumanza." };
  try {
    const cards = (await listCards()).filter((c) => c.debt !== null);
    if (!cards.length) return { ok: false, error: "Sumanza no da la deuda de la tarjeta." };
    const updated = cards.map((c) => c.updatedAt).filter((d): d is string => !!d).sort();
    return {
      ok: true,
      amount: Math.round(cards.reduce((s, c) => s + (c.debt ?? 0), 0) * 100) / 100,
      updatedAt: updated[0] ?? null,
      cards: cards.length,
    };
  } catch (e) {
    unstable_rethrow(e);
    console.error("Deuda de la Amex (Sumanza):", e);
    return { ok: false, error: "No se pudo leer Sumanza ahora." };
  }
}

/**
 * Amex en directo desde Sumanza (pestaña Amex, con sesión). La API solo se
 * llama desde el servidor con SUMANZA_API_KEY; al navegador le llegan los
 * movimientos ya preparados (sin IBAN ni ids de producto).
 */

const holderOf = (holder: string | null): "andrea" | "ricardo" | null => {
  const first = (holder ?? "").trim().split(/\s+/)[0]?.toLowerCase();
  return first === "andrea" || first === "ricardo" ? first : null;
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const shiftDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);

/** Gastos de la Amex de los 3 días antes y después del mes (para enlazar cargos del borde). */
async function edgePayments(ym: YearMonth) {
  const supabase = await createClient();
  const columns =
    "id, expense_date, concept, amount, paid_by, pending, comments, concept_id, purchase_id, wallet, payment_method_id, import_hash";
  const [before, after] = await Promise.all([
    supabase.from("amex_expenses").select(columns).eq("wallet", "amex").gte("expense_date", shiftDays(monthStart(ym), -3)).lt("expense_date", monthStart(ym)),
    supabase.from("amex_expenses").select(columns).eq("wallet", "amex").gt("expense_date", monthEnd(ym)).lte("expense_date", shiftDays(monthEnd(ym), 3)),
  ]);
  for (const r of [before, after]) if (r.error) throw new Error(`Error de base de datos: ${r.error.message}`);
  return [...(before.data ?? []), ...(after.data ?? [])].map((r) => toPayment(r as Record<string, unknown>));
}

/** Movimientos de las tarjetas en el mes, o el error si Sumanza no responde. */
export async function getAmexLive(ym: YearMonth): Promise<AmexLive> {
  await getDataContext();
  if (!sumanzaConfigured()) return { ok: false, error: "Falta la clave de Sumanza." };
  try {
    const [movements, cards, edge] = await Promise.all([
      cardMovementsBetween(monthStart(ym), monthEnd(ym)),
      listCards(),
      edgePayments(ym),
    ]);
    const last4 = new Map(cards.map((c) => [c.id, c.last4]));
    const updated = cards.map((c) => c.updatedAt).filter((d): d is string => !!d).sort();
    return {
      ok: true,
      updatedAt: updated[0] ?? null,
      edge,
      movements: movements
        .filter((m) => m.currency === "EUR")
        .map((m): LiveMovement => {
          const holder = holderOf(m.holder);
          const digits = last4.get(m.cardId);
          return {
            id: m.id,
            date: m.date,
            amount: Math.round(-m.amount * 100) / 100,
            description: m.description,
            card: [holder ? capital(holder) : m.cardName || "Tarjeta", digits ? `····${digits}` : ""].filter(Boolean).join(" "),
            holder,
            last4: digits ?? null,
            record: m.record,
          };
        }),
    };
  } catch (e) {
    // Las señales internas de Next (página que se prepara por adelantado) no son errores.
    unstable_rethrow(e);
    console.error("Amex en directo (Sumanza):", e);
    return { ok: false, error: "No se pudo leer Sumanza ahora." };
  }
}

/**
 * Añade a la app un cargo de Sumanza que faltaba (botón de la lista). Se lee
 * de Sumanza en el servidor (no se fía de lo que mande el navegador) y se
 * guarda como los de la importación diaria: pendiente, pagado por el titular
 * y con concepto solo si el historial lo deja claro (amexAutoConcept). Si ya está (mismo id), no se repite.
 */
export async function addSumanzaCharge(id: string): Promise<{ id: string }> {
  const ctx = await getDataContext();
  const m: CardMovement | null = await cardMovement(id);
  if (!m) throw new Error("Ese movimiento ya no está en Sumanza.");
  if (m.amount >= 0) throw new Error("Solo se añaden cargos, no abonos.");
  if (m.currency !== "EUR") throw new Error("Ese cargo no está en euros: apúntalo a mano.");
  const hash = `sz:${m.id}`;
  const supabase = await createClient();
  const { data: existing, error: findError } = await supabase.from("amex_expenses").select("id").eq("import_hash", hash).limit(1);
  if (findError) throw new Error(`Error de base de datos: ${findError.message}`);
  if (existing?.length) return { id: String(existing[0].id) };
  const paidBy: PaidBy = holderOf(m.holder) ?? "otros";
  const description = (m.description || "Amex").slice(0, 120);
  const autoConcept = await amexAutoConcept(supabase);
  const { data, error } = await supabase
    .from("amex_expenses")
    .insert({
      user_id: ctx.userId,
      expense_date: m.date,
      concept: description,
      amount: Math.round(-m.amount * 100) / 100,
      paid_by: paidBy,
      pending: true,
      comments: null,
      import_hash: hash,
      wallet: "amex",
      payment_method_id: null,
      concept_id: autoConcept(description),
      purchase_id: null,
      transaction_id: null,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Error de base de datos: ${error.message}`);
  return { id: String(data.id) };
}

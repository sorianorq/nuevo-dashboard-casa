import "server-only";
import { unstable_rethrow } from "next/navigation";
import { listCards, sumanzaConfigured } from "@/lib/amex/sumanza";
import { getDataContext } from "./session";

export type AmexOwed =
  | { ok: true; amount: number; updatedAt: string | null; cards: number }
  | { ok: false; error: string };

/**
 * Lo que se debe ahora en la Amex (pantalla de Casa): la suma de la deuda de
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

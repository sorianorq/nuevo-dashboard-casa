import "server-only";

/**
 * Cliente mínimo (solo lectura) de la API de Sumanza / ALL WR (Wealth API):
 * movimientos de las tarjetas American Express agregadas en Sumanza.
 * Documentación: https://app.sumanza.com/es/docs/api/ (OpenAPI en
 * https://app.sumanza.com/api/wealth/openapi.yaml). Clave `wrk_…` con
 * permiso `wealth:read` en SUMANZA_API_KEY (solo servidor).
 */

const BASE = "https://app.sumanza.com/api/v1/wealth/ext";
const PAGE = 100;
/** Tope de seguridad: 30 páginas = 3.000 movimientos. */
const MAX_PAGES = 30;

export type CardMovement = {
  id: string;
  date: string;
  /** Con signo, como lo da Sumanza: negativo = cargo, positivo = abono. */
  amount: number;
  currency: string;
  description: string;
  cardId: string;
  cardName: string;
  /** Nombre del titular de la tarjeta, tal cual (puede faltar). */
  holder: string | null;
};

export const sumanzaConfigured = () => !!process.env.SUMANZA_API_KEY?.trim();

type RawMovement = {
  uuid?: unknown;
  booking_date?: unknown;
  amount?: unknown;
  currency?: unknown;
  description?: unknown;
  display_title?: unknown;
  product?: { type?: unknown; uuid?: unknown; name?: unknown; holder_name?: unknown } | null;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

async function get(path: string): Promise<{ data?: unknown[]; has_more?: boolean }> {
  const key = process.env.SUMANZA_API_KEY?.trim();
  if (!key) throw new Error("Falta SUMANZA_API_KEY.");
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + path, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 429 && attempt < 2) {
      const wait = Math.min(Number(res.headers.get("retry-after")) || 5, 30);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    const body = (await res.json().catch(() => null)) as
      | { ok?: boolean; data?: unknown[]; has_more?: boolean; error?: { code?: string; message?: string } }
      | null;
    if (!res.ok || !body || body.ok === false) {
      const code = body?.error?.code ?? res.status;
      throw new Error(`Sumanza respondió ${code}${body?.error?.message ? `: ${body.error.message}` : ""}`);
    }
    return body;
  }
}

/** Movimientos de las tarjetas (todas las de la clave) desde una fecha (AAAA-MM-DD). */
export async function cardMovementsSince(from: string): Promise<CardMovement[]> {
  const out: CardMovement[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await get(`/movements?kind=cards&from=${from}&limit=${PAGE}&offset=${page * PAGE}`);
    for (const m of (body.data ?? []) as RawMovement[]) {
      const id = str(m.uuid);
      const date = str(m.booking_date);
      const amount = Number(m.amount);
      if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount)) continue;
      out.push({
        id,
        date,
        amount,
        currency: str(m.currency) || "EUR",
        description: (str(m.display_title) || str(m.description)).trim().replace(/\s+/g, " "),
        cardId: str(m.product?.uuid),
        cardName: str(m.product?.name),
        holder: str(m.product?.holder_name) || null,
      });
    }
    if (!body.has_more) return out;
  }
  throw new Error("Sumanza devolvió demasiados movimientos: revisa el periodo.");
}

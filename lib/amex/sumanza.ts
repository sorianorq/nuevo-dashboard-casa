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
  /** El registro tal como lo da Sumanza (para enseñarlo en la tabla). */
  record: SumanzaRecord;
};

/** Campos del listado de movimientos de Sumanza, tal cual (null = viene vacío). */
export type SumanzaRecord = {
  bookingDate: string;
  amount: string;
  currency: string;
  description: string | null;
  displayTitle: string | null;
  userDescription: string | null;
  category: string | null;
  reviewStatus: string | null;
  reconciliationStatus: string | null;
  attachmentCount: number | null;
  runningBalance: string | null;
  productType: string | null;
  productName: string | null;
  holderName: string | null;
  bank: string | null;
};

export const sumanzaConfigured = () => !!process.env.SUMANZA_API_KEY?.trim();

type RawMovement = {
  uuid?: unknown;
  booking_date?: unknown;
  amount?: unknown;
  currency?: unknown;
  description?: unknown;
  display_title?: unknown;
  user_description?: unknown;
  running_balance?: unknown;
  review_status?: unknown;
  reconciliation_status?: unknown;
  attachment_count?: unknown;
  category?: { name?: unknown; emoji?: unknown } | null;
  bank?: { name?: unknown } | null;
  product?: { type?: unknown; uuid?: unknown; name?: unknown; holder_name?: unknown } | null;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

async function get(path: string): Promise<{ data?: unknown; has_more?: boolean }> {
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
      | { ok?: boolean; data?: unknown; has_more?: boolean; error?: { code?: string; message?: string } }
      | null;
    if (!res.ok || !body || body.ok === false) {
      const code = body?.error?.code ?? res.status;
      throw new Error(`Sumanza respondió ${code}${body?.error?.message ? `: ${body.error.message}` : ""}`);
    }
    return body;
  }
}

function toMovement(m: RawMovement): CardMovement | null {
  const id = str(m.uuid);
  const date = str(m.booking_date);
  const amount = Number(m.amount);
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount)) return null;
  return {
    id,
    date,
    amount,
    currency: str(m.currency) || "EUR",
    description: (str(m.display_title) || str(m.description)).trim().replace(/\s+/g, " "),
    cardId: str(m.product?.uuid),
    cardName: str(m.product?.name),
    holder: str(m.product?.holder_name) || null,
    record: {
      bookingDate: date,
      amount: m.amount == null ? "" : String(m.amount),
      currency: str(m.currency),
      description: str(m.description) || null,
      displayTitle: str(m.display_title) || null,
      userDescription: str(m.user_description) || null,
      category: [str(m.category?.emoji), str(m.category?.name)].filter(Boolean).join(" ") || null,
      reviewStatus: str(m.review_status) || null,
      reconciliationStatus: str(m.reconciliation_status) || null,
      attachmentCount: typeof m.attachment_count === "number" ? m.attachment_count : null,
      runningBalance: m.running_balance == null ? null : String(m.running_balance),
      productType: str(m.product?.type) || null,
      productName: str(m.product?.name) || null,
      holderName: str(m.product?.holder_name) || null,
      bank: str(m.bank?.name) || null,
    },
  };
}

/** Movimientos de las tarjetas (todas las de la clave) entre dos fechas (AAAA-MM-DD, `to` opcional). */
export async function cardMovementsBetween(from: string, to?: string): Promise<CardMovement[]> {
  const out: CardMovement[] = [];
  const range = `from=${from}${to ? `&to=${to}` : ""}`;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await get(`/movements?kind=cards&${range}&limit=${PAGE}&offset=${page * PAGE}`);
    for (const m of (body.data ?? []) as RawMovement[]) {
      const mv = toMovement(m);
      if (mv) out.push(mv);
    }
    if (!body.has_more) return out;
  }
  throw new Error("Sumanza devolvió demasiados movimientos: revisa el periodo.");
}

export const cardMovementsSince = (from: string) => cardMovementsBetween(from);

/** Un movimiento por su id de Sumanza (null si no existe o no es de una tarjeta). */
export async function cardMovement(id: string): Promise<CardMovement | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  try {
    const body = (await get(`/movements/${id}`)) as { data?: unknown };
    const raw = body.data as RawMovement | undefined;
    if (!raw || raw.product?.type !== "card") return null;
    return toMovement(raw);
  } catch (e) {
    if (e instanceof Error && /not_found|404/.test(e.message)) return null;
    throw e;
  }
}

export type SumanzaCard = {
  id: string;
  last4: string | null;
  holder: string | null;
  updatedAt: string | null;
  /** Lo que se debe en la tarjeta según Amex (liability_value), en positivo; null si no viene. */
  debt: number | null;
};

/** Tarjetas de la clave: últimos 4 dígitos, deuda y hora de la última actualización. */
export async function listCards(): Promise<SumanzaCard[]> {
  const body = await get(`/products?type=cards&limit=100`);
  type RawCard = { uuid?: unknown; last4?: unknown; holder_name?: unknown; last_refresh_at?: unknown; liability_value?: unknown };
  return ((body.data ?? []) as RawCard[]).map((c) => {
    const debt = c.liability_value == null || c.liability_value === "" ? NaN : Number(c.liability_value);
    return {
      id: str(c.uuid),
      last4: str(c.last4) || null,
      holder: str(c.holder_name) || null,
      updatedAt: str(c.last_refresh_at) || null,
      debt: Number.isFinite(debt) ? Math.abs(debt) : null,
    };
  });
}

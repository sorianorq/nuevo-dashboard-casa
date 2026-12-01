import "server-only";
import { createClient } from "@/lib/supabase/server";
import { supermarketSummary, type SupermarketSummary } from "@/lib/calc/summary";
import {
  categoryBreakdown,
  purchasesOfMonth,
  storeBreakdown,
  type CategorySpend,
  type Purchase,
  type StoreSpend,
} from "@/lib/calc/supermarket";
import { addMonths, monthEnd, monthStart, type YearMonth } from "@/lib/months";
import { getSession } from "./session";
import { fetchAll, num } from "./query";

export type SupermarketData = {
  summary: SupermarketSummary;
  count: number;
  averageTicket: number | null;
  categories: CategorySpend[];
  stores: StoreSpend[];
  /** Compras del mes, de la más reciente a la más antigua. */
  purchases: Purchase[];
  /** Fecha de la primera compra registrada (para el selector de mes). */
  firstDate: string | null;
};

function toPurchase(r: Record<string, unknown>): Purchase {
  const items = Array.isArray(r.items) ? (r.items as Record<string, unknown>[]) : [];
  return {
    id: String(r.id),
    date: String(r.purchase_date),
    store: typeof r.store_name === "string" ? r.store_name : null,
    payment: typeof r.payment_type === "string" ? r.payment_type : null,
    total: num(r.total),
    // Agrupar siempre por catId (los nombres de categoría cambiaron).
    lines: items.map((i) => ({ catId: String(i.catId ?? "otros"), amount: num(i.amount) })),
    // Columnas del script 15 (si aún no existen, la compra va sin ticket).
    ticketPath: typeof r.ticket_path === "string" ? r.ticket_path : null,
    ticketLines: Array.isArray(r.ticket_lines)
      ? (r.ticket_lines as Record<string, unknown>[]).map((l) => ({
          text: String(l.text ?? ""),
          amount: num(l.amount),
          catId: String(l.catId ?? "otros"),
        }))
      : null,
  };
}

/**
 * Supermercado del mes. Sección compartida (la ven todos los roles): exige
 * sesión, pero no se filtra por Balance. Tabla oficial: `supermarket_purchases`
 * (no `purchase_batches` / `purchase_items`).
 */
export async function getSupermarket(ym: YearMonth, today: string): Promise<SupermarketData> {
  await getSession();
  const supabase = await createClient();
  const from = monthStart(addMonths(ym, -12));
  const to = monthEnd(ym);

  const [rows, first] = await Promise.all([
    fetchAll((a, b) =>
      supabase
        .from("supermarket_purchases")
        .select("*")
        .gte("purchase_date", from)
        .lte("purchase_date", to)
        .order("id")
        .range(a, b),
    ),
    supabase
      .from("supermarket_purchases")
      .select("purchase_date")
      .order("purchase_date", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);
  if (first.error) throw new Error(`Error de base de datos: ${first.error.message}`);
  const firstDate = first.data ? String(first.data.purchase_date) : null;

  const purchases = rows.map(toPurchase);
  const summary = supermarketSummary(
    purchases.map((p) => ({ purchase_date: p.date, total: p.total })),
    ym,
    today,
    firstDate,
  );
  const month = purchasesOfMonth(purchases, ym, today).sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  );

  // Quién pagó las compras con Amex (su gasto enlazado en Pagos).
  const amexIds = month.filter((p) => p.payment === "amex").map((p) => p.id);
  if (amexIds.length) {
    const { data, error } = await supabase.from("amex_expenses").select("purchase_id, paid_by").in("purchase_id", amexIds);
    if (error) throw new Error(`Error de base de datos: ${error.message}`);
    const paidBy = new Map((data ?? []).map((r) => [String(r.purchase_id), r.paid_by]));
    for (const p of month) {
      const v = paidBy.get(p.id);
      p.amexPaidBy = v === "andrea" || v === "ricardo" || v === "otros" ? v : null;
    }
  }

  return {
    summary,
    count: month.length,
    averageTicket: month.length ? Math.round((summary.spent / month.length) * 100) / 100 : null,
    categories: categoryBreakdown(purchases, ym, today, firstDate),
    stores: storeBreakdown(month),
    purchases: month,
    firstDate,
  };
}

/** Compras entre dos fechas (incluidas), para no importar dos veces un recibo. */
export async function listPurchasesBetween(
  from: string,
  to: string,
): Promise<{ id: string; date: string; total: number; store: string | null }[]> {
  await getSession();
  const supabase = await createClient();
  const rows = await fetchAll((a, b) =>
    supabase
      .from("supermarket_purchases")
      .select("id, purchase_date, total, store_name")
      .gte("purchase_date", from)
      .lte("purchase_date", to)
      .order("id")
      .range(a, b),
  );
  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.purchase_date),
    total: num(r.total),
    store: typeof r.store_name === "string" ? r.store_name : null,
  }));
}

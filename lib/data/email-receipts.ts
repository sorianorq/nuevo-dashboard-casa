import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { insertPurchase, type PurchaseInput } from "./supermarket-edit";
import { fetchAll, num } from "./query";

/**
 * Datos de la importación automática de recibos del correo (tarea diaria,
 * sin sesión: clave de servicio). Las compras se guardan a nombre del
 * usuario de la app cuyo correo es el buzón que se lee (GMAIL_IMAP_USER).
 */

export type ExistingPurchase = { id: string; date: string; total: number; store: string | null };

/** Usuario de la app dueño del buzón (mismo correo), o null. */
export async function receiptsOwnerId(): Promise<string | null> {
  const email = process.env.GMAIL_IMAP_USER?.trim().toLowerCase();
  if (!email) return null;
  const admin = createAdminClient();
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error(`Error al buscar el usuario: ${error.message}`);
    const user = data.users.find((u) => u.email?.toLowerCase() === email);
    if (user) return user.id;
    if (data.users.length < 100) break;
  }
  return null;
}

/** Compras de Supermercado entre dos fechas (todas, para no repetir recibos). */
export async function purchasesBetweenForImport(from: string, to: string): Promise<ExistingPurchase[]> {
  const admin = createAdminClient();
  const rows = await fetchAll((a, b) =>
    admin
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

/** Guarda una compra leída de un recibo del correo (sin foto). */
export async function addImportedPurchase(userId: string, input: PurchaseInput): Promise<{ id: string }> {
  return insertPurchase(createAdminClient(), userId, input);
}

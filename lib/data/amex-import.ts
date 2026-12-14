import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PaidBy } from "@/lib/calc/pagos";
import { fetchAll, num } from "./query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildAutoConcept } from "@/lib/import/auto-concept";

/**
 * Datos de la importación automática de la Amex desde Sumanza (tarea diaria,
 * sin sesión: clave de servicio, autorizado por Ricardo el 02/12/2026).
 * Solo lee y añade filas en `amex_expenses` con `wallet = 'amex'`; nunca
 * cambia ni borra las que ya hay.
 */

export type ExistingAmex = { id: string; date: string; amount: number; hash: string | null };

export type NewAmexExpense = {
  date: string;
  description: string;
  /** Positivo = gasto (convención de `amex_expenses`). */
  amount: number;
  paidBy: PaidBy;
  /** Identificador estable para no repetir: `sz:<uuid del movimiento>`. */
  hash: string;
};

/** Usuario de la app con ese correo, o null. */
export async function userIdByEmail(email: string): Promise<string | null> {
  const wanted = email.trim().toLowerCase();
  if (!wanted) return null;
  const admin = createAdminClient();
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error(`Error al buscar el usuario: ${error.message}`);
    const user = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (user) return user.id;
    if (data.users.length < 100) break;
  }
  return null;
}

/** Gastos de la Amex entre dos fechas (todos, para no repetir). */
export async function amexExpensesBetween(from: string, to: string): Promise<ExistingAmex[]> {
  const admin = createAdminClient();
  const rows = await fetchAll((a, b) =>
    admin
      .from("amex_expenses")
      .select("id, expense_date, amount, import_hash")
      .eq("wallet", "amex")
      .gte("expense_date", from)
      .lte("expense_date", to)
      .order("id")
      .range(a, b),
  );
  return rows.map((r) => ({
    id: String(r.id),
    date: String(r.expense_date),
    amount: num(r.amount),
    hash: typeof r.import_hash === "string" ? r.import_hash : null,
  }));
}

/** ¿Ya hay algún gasto con alguno de estos identificadores (en cualquier fecha)? */
export async function amexHashesPresent(hashes: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  if (!hashes.length) return found;
  const admin = createAdminClient();
  for (let i = 0; i < hashes.length; i += 100) {
    const { data, error } = await admin.from("amex_expenses").select("import_hash").in("import_hash", hashes.slice(i, i + 100));
    if (error) throw new Error(`Error de base de datos: ${error.message}`);
    for (const r of data ?? []) if (typeof r.import_hash === "string") found.add(r.import_hash);
  }
  return found;
}

/**
/**
 * Concepto automático para un gasto nuevo de la Amex (decisión de Ricardo,
 * 04/12/2026): la misma regla que los movimientos del banco (buildAutoConcept:
 * misma descripción sin números, ≥ 2 usos y los 3 últimos con el mismo
 * concepto), aprendida de los gastos de la Amex que ya tienen concepto. Solo
 * conceptos de Casa (la Amex es gasto de Casa) que no estén archivados ni sean
 * subtotales. Sirve con el cliente de servicio o con el de la sesión.
 */
export async function amexAutoConcept(client: SupabaseClient) {
  const [history, concepts] = await Promise.all([
    fetchAll((a, b) =>
      client
        .from("amex_expenses")
        .select("id, expense_date, concept, concept_id")
        .eq("wallet", "amex")
        .not("concept_id", "is", null)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) => client.from("andrea_concepts").select("id, kind, archived").eq("owner", "casa").order("id").range(a, b)),
  ]);
  return buildAutoConcept(
    history.map((r) => ({ description: String(r.concept ?? ""), conceptId: String(r.concept_id), date: String(r.expense_date) })),
    new Set(concepts.filter((c) => !c.archived && c.kind !== "subtotal").map((c) => String(c.id))),
  );
}

/**
 * Añade gastos de la Amex pagados por el titular de la tarjeta y pendientes
 * de abonar (decisiones del 02/12 y del 14/12/2026), con concepto solo si el historial lo deja
 * claro (amexAutoConcept); si no, sin concepto para asignarlo después.
 */
export async function addAmexExpenses(userId: string, rows: NewAmexExpense[]): Promise<{ added: number; withConcept: number }> {
  if (!rows.length) return { added: 0, withConcept: 0 };
  const admin = createAdminClient();
  const autoConcept = await amexAutoConcept(admin);
  const { data, error } = await admin
    .from("amex_expenses")
    .insert(
      rows.map((r) => ({
        user_id: userId,
        expense_date: r.date,
        concept: r.description,
        amount: r.amount,
        paid_by: r.paidBy,
        pending: r.paidBy !== "otros",
        comments: null,
        import_hash: r.hash,
        wallet: "amex",
        payment_method_id: null,
        concept_id: autoConcept(r.description),
        purchase_id: null,
        transaction_id: null,
      })),
    )
    .select("id, concept_id");
  if (error) throw new Error(`Error de base de datos: ${error.message}`);
  return { added: data?.length ?? 0, withConcept: (data ?? []).filter((d) => d.concept_id).length };
}

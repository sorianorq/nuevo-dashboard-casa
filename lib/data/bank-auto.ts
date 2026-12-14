import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { ownerFromOwnershipScope } from "@/lib/balance";
import { BankError, bankConfigured, fetchTransactions, toParsedRows } from "@/lib/banking/enable-banking";
import { classify, initialFlow, markBankDuplicates, type ExistingKeys } from "@/lib/import/dedupe";
import { duplicateKey, type ParsedRow } from "@/lib/import/normalize";
import { buildAutoConcept } from "@/lib/import/auto-concept";
import type { Owner } from "@/lib/balance";
import { fetchAll, num } from "./query";

/**
 * Importación automática de movimientos del banco (tarea diaria de Vercel, sin
 * sesión; decisión de Ricardo, 04/12/2026, que cambia el «solo con botón» del
 * 26/11). Hace lo mismo que «Traer del banco» con cada cuenta conectada y con
 * permiso vigente, sea de quien sea: trae lo contabilizado desde el último día
 * guardado (incluido), descarta duplicados con las mismas reglas y guarda el
 * resto a nombre de quien conectó la cuenta, con concepto solo si el
 * historial del Balance lo deja claro (buildAutoConcept; decisión de Ricardo,
 * 04/12/2026) y, si no, sin concepto para revisarlo. El recibo de la
 * Amex entra como gasto normal de Casa (`initialFlow`, 14/12/2026). Nunca cambia ni borra
 * movimientos que ya están. Clave de servicio: solo desde la tarea diaria.
 */

/** Días hacia atrás la primera vez que se trae una cuenta (PSD2 suele dar 90). */
const FIRST_SYNC_DAYS = 89;
const MAX_ROWS = 3000;

export type AutoBankResult = { account: string; inserted: number; withConcept: number; error: string | null };

const dbError = (e: { message: string }) => new Error(`Error de base de datos: ${e.message}`);

export async function autoSyncBanks(): Promise<AutoBankResult[]> {
  if (!bankConfigured()) throw new Error("La conexión con bancos no está configurada.");
  const admin = createAdminClient();
  const { data: links, error } = await admin
    .from("bank_links")
    .select("account_id, eb_account_uid, user_id, bank_sessions!inner(status, valid_until)");
  if (error) throw dbError(error);
  const live = (links ?? []).filter((l) => {
    const s = (Array.isArray(l.bank_sessions) ? l.bank_sessions[0] : l.bank_sessions) as { status?: string; valid_until?: string | null };
    return s?.status === "active" && (!s.valid_until || new Date(s.valid_until).getTime() > Date.now());
  });
  if (!live.length) return [];

  const { data: accounts, error: accError } = await admin
    .from("accounts")
    .select("id, name, ownership_scope")
    .in(
      "id",
      live.map((l) => l.account_id),
    );
  if (accError) throw dbError(accError);

  const conceptFor = new Map<Owner, (description: string) => string | null>();
  const out: AutoBankResult[] = [];
  for (const link of live) {
    const account = accounts?.find((a) => a.id === link.account_id);
    const owner = account ? ownerFromOwnershipScope(account.ownership_scope) : null;
    const result: AutoBankResult = { account: account?.name ?? "Cuenta", inserted: 0, withConcept: 0, error: null };
    out.push(result);
    if (!account || !owner) {
      result.error = "Cuenta sin Balance.";
      continue;
    }
    try {
      const accountId = String(account.id);
      const last = await lastDay(accountId);
      const from = last?.date ?? new Date(Date.now() - FIRST_SYNC_DAYS * 86400_000).toISOString().slice(0, 10);
      // Sin cabeceras del usuario: cuenta para el límite de 4 consultas al día del banco.
      let rows: ParsedRow[] = toParsedRows(await fetchTransactions(String(link.eb_account_uid), from));
      if (rows.length > MAX_ROWS) rows = rows.slice(-MAX_ROWS);

      if (!conceptFor.has(owner)) conceptFor.set(owner, await autoConceptFor(owner));
      const autoConcept = conceptFor.get(owner)!;
      const existing = await existingKeys(accountId);
      const parsed = markBankDuplicates(accountId, rows, existing, last)
        .filter((r) => !r.duplicate)
        .map((r) => ({ line: r.line, date: r.date, description: r.description, amount: r.amount, balance: r.balance }));
      // Como «Traer del banco»: se vuelve a comprobar con lo guardado justo antes de insertar.
      const status = classify(accountId, parsed, await existingKeys(accountId));
      const fresh = parsed.map((r, i) => ({ ...r, hash: status[i].hash, duplicate: status[i].duplicate })).filter((r) => !r.duplicate);

      for (let i = 0; i < fresh.length; i += 500) {
        const { data, error: insError } = await admin
          .from("transactions")
          .insert(
            fresh.slice(i, i + 500).map((r) => ({
              user_id: link.user_id,
              account_id: accountId,
              owner,
              transaction_date: r.date,
              description: r.description,
              amount: r.amount,
              balance: r.balance,
              movement_type: r.amount >= 0 ? "income" : "expense",
              import_hash: r.hash,
              concept_id: initialFlow(r.description, r.amount) === "normal" ? autoConcept(r.description) : null,
              flow: initialFlow(r.description, r.amount),
            })),
          )
          .select("id, concept_id");
        if (insError) throw dbError(insError);
        result.inserted += data?.length ?? 0;
        result.withConcept += (data ?? []).filter((d) => d.concept_id).length;
      }
      const { error: upError } = await admin
        .from("bank_links")
        .update({ last_synced_at: new Date().toISOString() })
        .eq("account_id", accountId);
      if (upError) throw dbError(upError);
    } catch (e) {
      result.error = e instanceof BankError || e instanceof Error ? e.message : "No se pudo traer esta cuenta.";
    }
  }
  return out;
}

/** Último día con movimientos en la cuenta y los importes de ese día. */
async function lastDay(accountId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("transactions")
    .select("transaction_date")
    .eq("account_id", accountId)
    .order("transaction_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw dbError(error);
  if (!data) return null;
  const date = String(data.transaction_date);
  const { data: same, error: e2 } = await admin.from("transactions").select("amount").eq("account_id", accountId).eq("transaction_date", date);
  if (e2) throw dbError(e2);
  return { date, amounts: (same ?? []).map((r) => Math.round(num(r.amount) * 100) / 100) };
}

/** import_hash y claves fecha|importe|descripción ya guardadas en la cuenta. */
async function existingKeys(accountId: string): Promise<ExistingKeys> {
  const admin = createAdminClient();
  const rows = await fetchAll((a, b) =>
    admin
      .from("transactions")
      .select("id, transaction_date, amount, description, import_hash")
      .eq("account_id", accountId)
      .order("id")
      .range(a, b),
  );
  const hashes = new Set<string>();
  const keys = new Map<string, number>();
  for (const r of rows) {
    if (r.import_hash) hashes.add(String(r.import_hash));
    const key = duplicateKey(String(r.transaction_date), num(r.amount), String(r.description ?? ""));
    keys.set(key, (keys.get(key) ?? 0) + 1);
  }
  return { hashes, keys };
}

/** Concepto automático de un Balance: su historial con concepto y los conceptos que se pueden usar. */
async function autoConceptFor(owner: Owner) {
  const admin = createAdminClient();
  const [history, concepts] = await Promise.all([
    fetchAll((a, b) =>
      admin
        .from("transactions")
        .select("id, transaction_date, description, concept_id")
        .eq("owner", owner)
        .eq("flow", "normal")
        .not("concept_id", "is", null)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) => admin.from("andrea_concepts").select("id, kind, archived").eq("owner", owner).order("id").range(a, b)),
  ]);
  return buildAutoConcept(
    history.map((r) => ({ description: String(r.description ?? ""), conceptId: String(r.concept_id), date: String(r.transaction_date) })),
    new Set(concepts.filter((c) => !c.archived && c.kind !== "subtotal").map((c) => String(c.id))),
  );
}

"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import {
  applyConceptToMany,
  proposeConcepts,
  createAccount,
  createConcept,
  deleteAccount,
  existingImportKeys,
  findSimilar,
  getDataContext,
  insertTransactions,
  listConcepts,
  setTransactionConcept,
  setTransactionFlow,
  manualConflicts,
  bankLinkFor,
  lastTransactionDay,
  listAccounts,
  listBankConnections,
  markSynced,
} from "@/lib/data";
import { BankError, fetchTransactions, toParsedRows } from "@/lib/banking/enable-banking";
import { parseBalanceTab } from "@/lib/balance";
import { importHash } from "@/lib/import/hash";
import { duplicateKey, type ParsedRow } from "@/lib/import/normalize";
import {
  ACCOUNT_TYPES,
  SECTION_ORDER,
  isFlow,
  type Account,
  type AccountType,
  type ConceptOption,
  type ConceptSection,
  type Flow,
} from "@/lib/labels";

/**
 * Acciones de Movimientos y Cargar extracto. Cada una vuelve a leer la
 * sesión y resuelve el Balance en el servidor a partir de la pestaña
 * (casa | personal): el navegador nunca elige usuario ni owner directamente.
 */

export type ActionResult<T> = ({ ok: true } & T) | { ok: false; error: string };

async function ctxFor(tab: unknown) {
  return getDataContext({ balance: parseBalanceTab(tab) });
}

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    console.error(e);
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo completar la acción." };
  }
}

// uuid, o entero por si alguna tabla antigua usa ids numéricos.
const isId = (v: unknown): v is string =>
  typeof v === "string" && (/^[0-9a-f-]{36}$/i.test(v) || /^\d{1,18}$/.test(v));

// --- Movimientos ------------------------------------------------------------

export type SimilarTx = { id: string; date: string; description: string; amount: number; hasConcept: boolean };

/**
 * Cambia el concepto de un movimiento. Devuelve los parecidos (misma
 * descripción sin números) para preguntar si se les aplica también; no
 * cambia nada más sin confirmación.
 */
export async function changeConcept(tab: string, txId: string, conceptId: string | null) {
  return run(async () => {
    if (!isId(txId) || (conceptId !== null && !isId(conceptId))) throw new Error("Datos no válidos.");
    const ctx = await ctxFor(tab);
    const tx = await setTransactionConcept(ctx, txId, conceptId);
    const similar: SimilarTx[] = conceptId
      ? (await findSimilar(ctx, tx, conceptId)).map(({ id, date, description, amount, conceptId: c }) => ({
          id,
          date,
          description,
          amount,
          hasConcept: c !== null,
        }))
      : [];
    refresh();
    return { similar };
  });
}

export async function applyToSimilar(tab: string, ids: string[], conceptId: string) {
  return run(async () => {
    if (!Array.isArray(ids) || ids.length > 2000 || !ids.every(isId) || !isId(conceptId)) {
      throw new Error("Datos no válidos.");
    }
    const ctx = await ctxFor(tab);
    const updated = await applyConceptToMany(ctx, ids, conceptId);
    refresh();
    return { updated };
  });
}

export async function changeFlow(tab: string, txId: string, flow: Flow) {
  return run(async () => {
    if (!isId(txId) || !isFlow(flow)) throw new Error("Datos no válidos.");
    const ctx = await ctxFor(tab);
    await setTransactionFlow(ctx, txId, flow);
    refresh();
    return {};
  });
}

export async function newConcept(tab: string, name: string, section: ConceptSection) {
  return run(async () => {
    if (typeof name !== "string" || !SECTION_ORDER.includes(section)) throw new Error("Datos no válidos.");
    const ctx = await ctxFor(tab);
    const concept: ConceptOption = await createConcept(ctx, ctx.owner, name, section);
    return { concept };
  });
}

// --- Cuentas ----------------------------------------------------------------

/**
 * Quita una cuenta (Casa o la persona). Sus movimientos pasan a `target`
 * (otra cuenta del mismo Balance) o a la «Cuenta Raw» ("raw").
 */
export async function removeAccount(accountId: string, target: string = "raw") {
  return run(async () => {
    if (!isId(accountId) || (target !== "raw" && !isId(target))) throw new Error("Cuenta no válida.");
    const ctx = await getDataContext();
    const res = await deleteAccount(ctx, accountId, target);
    refresh();
    return res;
  });
}

// --- Traer del banco --------------------------------------------------------

export async function addAccount(tab: string, input: { name: string; bank: string; accountType: AccountType }) {
  return run(async () => {
    if (!input || typeof input.name !== "string" || typeof input.bank !== "string" || !(input.accountType in ACCOUNT_TYPES)) {
      throw new Error("Datos no válidos.");
    }
    const ctx = await ctxFor(tab);
    const account: Account = await createAccount(ctx, ctx.owner, input);
    refresh();
    return { account };
  });
}

const MAX_ROWS = 3000;

/**
 * Duplicados. Las filas idénticas (fecha|importe|descripción normalizada) de un
 * mismo archivo son movimientos distintos (p. ej. dos transferencias iguales el
 * mismo día) y se numeran por orden de aparición. La aparición n.º k es
 * duplicada si su import_hash ya existe en la cuenta o si la cuenta ya tiene al
 * menos k movimientos con esa clave (también con la descripción tal como la
 * leía la app anterior). Así, volver a cargar el mismo archivo no duplica nada
 * y, si solo faltaba una de dos filas iguales, se importa solo esa.
 */
function classify(accountId: string, rows: ParsedRow[], existing: { hashes: Set<string>; keys: Map<string, number> }) {
  const occurrences = new Map<string, number>();
  return rows.map((r) => {
    const key = duplicateKey(r.date, r.amount, r.description);
    const occurrence = (occurrences.get(key) ?? 0) + 1;
    occurrences.set(key, occurrence);
    const hash = importHash(accountId, r, occurrence);
    const legacyKey = r.legacyDescription ? duplicateKey(r.date, r.amount, r.legacyDescription) : null;
    const saved = Math.max(existing.keys.get(key) ?? 0, legacyKey ? (existing.keys.get(legacyKey) ?? 0) : 0);
    const duplicate: "db" | null = existing.hashes.has(hash) || occurrence <= saved ? "db" : null;
    return { hash, duplicate };
  });
}

export type PreviewRow = ParsedRow & {
  duplicate: "db" | null;
};

/** Días hacia atrás la primera vez que se trae una cuenta del banco (PSD2 suele dar 90). */
const FIRST_SYNC_DAYS = 89;

/** IP y navegador del usuario: el banco los pide cuando la consulta la hace alguien presente. */
async function psuHeaders() {
  const h = await headers();
  return { ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null, userAgent: h.get("user-agent") };
}

type Ctx = Awaited<ReturnType<typeof ctxFor>>;

/**
 * Trae del banco los movimientos contabilizados desde el último día que ya
 * tiene la cuenta (incluido) y marca duplicados. Ese primer
 * día, un movimiento con el mismo importe que uno ya guardado se da por
 * duplicado (el banco y los extractos antiguos describen distinto).
 */
async function bankPreview(ctx: Ctx, accountId: string) {
  const link = await bankLinkFor(ctx, accountId);
  if (!link) throw new Error("Esta cuenta no está conectada con el banco.");
  if (!link.active) throw new Error("El permiso del banco ha caducado. Vuelve a conectarlo en «Bancos».");

  const last = await lastTransactionDay(ctx, accountId);
  const from = last?.date ?? new Date(Date.now() - FIRST_SYNC_DAYS * 86400_000).toISOString().slice(0, 10);
  let rows: ParsedRow[];
  try {
    rows = toParsedRows(await fetchTransactions(link.ebAccountUid, from, await psuHeaders()));
  } catch (e) {
    if (e instanceof BankError) throw new Error(e.message);
    throw e;
  }
  if (rows.length > MAX_ROWS) rows = rows.slice(-MAX_ROWS);

  const existing = await existingImportKeys(ctx, accountId);
  const status = classify(accountId, rows, existing);
  // Mismo día que el último guardado: cada importe ya guardado «gasta» un movimiento del banco.
  const sameDay = new Map<number, number>();
  for (const a of last?.amounts ?? []) sameDay.set(a, (sameDay.get(a) ?? 0) + 1);

  const preview: PreviewRow[] = rows.map((r, i) => {
    let duplicate = status[i].duplicate;
    if (!duplicate && last && r.date === last.date) {
      const left = sameDay.get(r.amount) ?? 0;
      if (left > 0) {
        sameDay.set(r.amount, left - 1);
        duplicate = "db";
      }
    }
    return { ...r, duplicate };
  });
  return { rows: preview, from, aspsp: link.aspsp };
}

/**
 * Guarda los movimientos que no estén ya en la cuenta (vuelve a comprobar
 * duplicados: puede haber entrado otra importación entre medias).
 */
async function insertNew(ctx: Ctx, accountId: string, parsed: ParsedRow[], conceptIds: (string | null)[]) {
  const status = classify(accountId, parsed, await existingImportKeys(ctx, accountId));
  const fresh = parsed
    .map((r, i) => ({ ...r, importHash: status[i].hash, conceptId: conceptIds[i], duplicate: status[i].duplicate }))
    // Del banco ya se descartaron en la vista previa los del día de corte; aquí, solo los exactos.
    .filter((r) => !r.duplicate);
  const inserted = await insertTransactions(ctx, accountId, fresh);
  return { fresh, inserted, duplicates: parsed.length - fresh.length };
}

export type BankSyncAccount = {
  name: string;
  owner: string;
  inserted: number;
  error: string | null;
};

/** Concepto aprendido para un movimiento sin concepto, pendiente de confirmar. */
export type ProposalRow = {
  tab: "casa" | "personal";
  balance: string;
  id: string;
  date: string;
  description: string;
  amount: number;
  conceptId: string;
  conceptName: string;
};

/**
 * Botón de Movimientos: trae del banco, de una vez, todas las cuentas que
 * este usuario tiene conectadas (Casa y la persona) y guarda los movimientos
 * nuevos **sin concepto** (los duplicados se descartan). Después propone, sin
 * guardar, el concepto aprendido para los que no tienen (nuevos y antiguos):
 * se asignan solo los que la persona confirme (`applyProposals`).
 */
export async function syncAllBanks() {
  return run(async () => {
    const base = await getDataContext();
    const { links } = await listBankConnections(base);
    const accounts: BankSyncAccount[] = [];
    const proposals: ProposalRow[] = [];

    for (const tab of ["casa", "personal"] as const) {
      const ctx = await ctxFor(tab);
      const own = (await listAccounts(ctx, ctx.owner)).filter((a) => links.some((l) => l.accountId === a.id));
      if (own.length === 0) continue;

      for (const account of own) {
        const out: BankSyncAccount = { name: account.name, owner: ctx.owner, inserted: 0, error: null };
        accounts.push(out);
        try {
          const { rows } = await bankPreview(ctx, account.id);
          const parsed: ParsedRow[] = rows
            .filter((r) => !r.duplicate)
            .map((r) => ({ line: r.line, date: r.date, description: r.description, amount: r.amount, balance: r.balance }));
          const { inserted } = await insertNew(ctx, account.id, parsed, parsed.map(() => null));
          await markSynced(account.id);
          out.inserted = inserted;
        } catch (e) {
          console.error(e);
          out.error = e instanceof Error ? e.message : "No se pudo traer esta cuenta.";
        }
      }

      try {
        proposals.push(...(await proposalsFor(ctx, tab)));
      } catch (e) {
        console.error(e);
      }
    }

    if (accounts.length === 0) throw new Error("No tienes cuentas conectadas con el banco. Conéctalas en «Bancos».");
    if (accounts.some((a) => a.inserted > 0)) refresh();
    return { accounts, proposals };
  });
}

async function proposalsFor(ctx: Ctx, tab: "casa" | "personal"): Promise<ProposalRow[]> {
  const concepts = await listConcepts(ctx, ctx.owner);
  const names = new Map(concepts.map((c) => [c.id, c.name]));
  const found = await proposeConcepts(ctx, new Set(names.keys()));
  return found.map((p) => ({
    ...p,
    tab,
    balance: ctx.owner,
    conceptName: names.get(p.conceptId) ?? "",
  }));
}

/**
 * Guarda las propuestas que la persona ha confirmado. Solo a movimientos que
 * siguen sin concepto. Lo escrito a mano en Balances no se toca: se avisa de
 * cuántos caen en un mes con importe escrito.
 */
export async function applyProposals(items: { tab: string; id: string; conceptId: string; date: string }[]) {
  return run(async () => {
    if (
      !Array.isArray(items) ||
      items.length > 2000 ||
      !items.every(
        (it) => (it?.tab === "casa" || it?.tab === "personal") && isId(it.id) && isId(it.conceptId) && /^\d{4}-\d{2}-\d{2}$/.test(it.date),
      )
    ) {
      throw new Error("Datos no válidos.");
    }
    let updated = 0;
    let manual = 0;
    for (const tab of ["casa", "personal"] as const) {
      const mine = items.filter((it) => it.tab === tab);
      if (mine.length === 0) continue;
      const ctx = await ctxFor(tab);
      const byConcept = new Map<string, string[]>();
      for (const it of mine) byConcept.set(it.conceptId, [...(byConcept.get(it.conceptId) ?? []), it.id]);
      for (const [conceptId, ids] of byConcept) updated += await applyConceptToMany(ctx, ids, conceptId, true);
      const conflicts = await manualConflicts(ctx, mine.map((it) => cellOf(it.conceptId, it.date)));
      const hit = new Set(conflicts.map((c) => `${c.conceptId}|${c.year}|${c.month}`));
      manual += mine.filter((it) => hit.has(`${it.conceptId}|${Number(it.date.slice(0, 4))}|${Number(it.date.slice(5, 7))}`)).length;
    }
    if (updated > 0) refresh();
    return { updated, manual };
  });
}

/** Mes (año, mes) de una fecha «aaaa-mm-dd». */
const cellOf = (conceptId: string, date: string) => ({ conceptId, year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) });

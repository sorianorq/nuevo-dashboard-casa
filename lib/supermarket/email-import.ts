import "server-only";
import { addImportedPurchase, purchasesBetweenForImport, receiptsOwnerId, type ExistingPurchase } from "@/lib/data";
import { SUPER_CATEGORY_NAME } from "@/lib/labels";
import { todayIso } from "@/lib/months";
import { fetchReceiptEmails } from "@/lib/mail/receipts";
import { readReceiptText } from "./ticket";
import { addDaysIso } from "./receipt-match";

/**
 * Importación automática de los recibos del correo (cada día a las 21:00,
 * app/api/cron/recibos): busca los recibos de los últimos días, los lee con
 * Claude y guarda como compra los que aún no están (misma fecha ±1 día y
 * mismo total). Un recibo que no se lee bien, o cuyas líneas no suman el
 * total, no se guarda.
 */

const CONCURRENCY = 4;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type ImportResult = {
  found: number;
  added: { date: string; total: number }[];
  already: number;
  failed: { emailDate: string | null; problem: string }[];
};

const sameDayish = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= 86_400_000;
const isDuplicate = (existing: ExistingPurchase[], date: string, total: number) =>
  existing.some((p) => Math.abs(p.total - total) < 0.01 && sameDayish(p.date, date));

export async function importEmailReceipts(days: number): Promise<ImportResult> {
  const userId = await receiptsOwnerId();
  if (!userId) throw new Error("No hay ningún usuario de la app con el correo de GMAIL_IMAP_USER.");

  const emails = await fetchReceiptEmails(days);
  const result: ImportResult = { found: emails.length, added: [], already: 0, failed: [] };
  if (!emails.length) return result;

  const reads = new Array<Awaited<ReturnType<typeof readReceiptText>> | null>(emails.length).fill(null);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, emails.length) }, async () => {
      while (next < emails.length) {
        const i = next++;
        reads[i] = await readReceiptText(emails[i].text, emails[i].date).catch((e) => {
          console.error("Leer recibo del correo:", e);
          return null;
        });
      }
    }),
  );

  const today = todayIso();
  const existing = await purchasesBetweenForImport(addDaysIso(today, -days - 3), addDaysIso(today, 1));
  const stores = [...new Set(existing.map((p) => p.store).filter((s): s is string => !!s))];

  // Del más antiguo al más reciente.
  for (let i = emails.length - 1; i >= 0; i--) {
    const e = emails[i];
    const read = reads[i];
    const fail = (problem: string) => result.failed.push({ emailDate: e.date, problem });
    if (!read) {
      fail("No se pudo leer.");
      continue;
    }
    if (!read.is_receipt || read.lines.length === 0) {
      fail(read.problem ?? "No parece un recibo de compra.");
      continue;
    }
    const date = read.date && /^\d{4}-\d{2}-\d{2}$/.test(read.date) && read.date <= today ? read.date : e.date;
    if (!date) {
      fail("Sin fecha.");
      continue;
    }
    const lines = read.lines.map((l) => ({
      text: l.text,
      amount: round2(l.amount),
      catId: l.category in SUPER_CATEGORY_NAME ? l.category : "otros",
    }));
    const sum = round2(lines.reduce((s, l) => s + l.amount, 0));
    if (read.total !== null && Math.abs(sum - read.total) >= 0.01) {
      fail(`Las líneas suman ${sum} y el total es ${read.total}.`);
      continue;
    }
    if (isDuplicate(existing, date, sum)) {
      result.already++;
      continue;
    }
    const raw = read.store?.trim() || "Cobardes y Gallinas";
    const store = stores.find((s) => s.toLowerCase() === raw.toLowerCase()) ?? raw;
    try {
      const { id } = await addImportedPurchase(userId, {
        date,
        store,
        payment: read.payment ?? "tarjeta",
        // Solo cuenta si se pagó con Amex.
        paidBy: "ricardo",
        lines: [],
        ticket: { path: null, lines },
      });
      existing.push({ id, date, total: sum, store });
      result.added.push({ date, total: sum });
    } catch (err) {
      console.error("Guardar recibo del correo:", err);
      fail(err instanceof Error ? err.message : "No se pudo guardar.");
    }
  }
  return result;
}

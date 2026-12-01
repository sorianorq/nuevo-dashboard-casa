import { getSession, listPurchasesBetween } from "@/lib/data";
import { fetchReceiptEmails, mailConfigured, MailNotConfigured } from "@/lib/mail/receipts";
import { readReceiptText } from "@/lib/supermarket/ticket";
import { addDaysIso } from "@/lib/supermarket/receipt-match";

/**
 * Recibos del correo para Supermercado: busca en Gmail los recibos
 * (lib/mail/receipts.ts), los lee con Claude y marca los que ya están entre
 * las compras (misma fecha y total). No guarda nada: cada recibo se revisa y
 * se guarda desde el editor de compras.
 */
export const maxDuration = 300;

const CONCURRENCY = 4;

export async function GET(request: Request) {
  try {
    await getSession();
  } catch {
    return Response.json({ ok: false, error: "Vuelve a entrar en la app." }, { status: 401 });
  }
  if (!mailConfigured()) return Response.json({ ok: false, configured: false, error: new MailNotConfigured().message });

  const days = Math.min(400, Math.max(7, Number(new URL(request.url).searchParams.get("dias")) || 90));
  try {
    const emails = await fetchReceiptEmails(days);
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

    const dates = reads.flatMap((r, i) => [r?.date, emails[i].date]).filter((d): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d));
    const existing = dates.length
      ? await listPurchasesBetween(addDaysIso(dates.reduce((a, b) => (a < b ? a : b)), -3), addDaysIso(dates.reduce((a, b) => (a > b ? a : b)), 3))
      : [];

    const receipts = emails.map((e, i) => {
      const read = reads[i];
      if (!read) return { id: e.id, emailDate: e.date, ok: false as const, problem: "No se pudo leer este recibo." };
      if (!read.is_receipt || read.lines.length === 0) {
        return { id: e.id, emailDate: e.date, ok: false as const, problem: read.problem ?? "No parece un recibo de compra." };
      }
      const date = read.date ?? e.date;
      const total = read.total ?? read.lines.reduce((s, l) => s + l.amount, 0);
      // Ya apuntada: misma fecha (±1 día por si se apuntó al día siguiente) y mismo total.
      const dup = existing.find(
        (p) => Math.abs(p.total - total) < 0.01 && date !== null && Math.abs(Date.parse(p.date) - Date.parse(date)) <= 86_400_000,
      );
      return {
        id: e.id,
        emailDate: e.date,
        ok: true as const,
        read: { ...read, date },
        duplicate: dup ? { id: dup.id, date: dup.date, store: dup.store, total: dup.total } : null,
      };
    });
    return Response.json({ ok: true, days, receipts });
  } catch (e) {
    console.error("Recibos del correo:", e);
    const msg = e instanceof Error ? e.message : "";
    const auth = /auth|credentials|login|invalid/i.test(msg);
    return Response.json({
      ok: false,
      configured: true,
      error: auth
        ? "Gmail no acepta la contraseña de aplicación. Revisa GMAIL_IMAP_USER y GMAIL_IMAP_APP_PASSWORD."
        : "No se pudo consultar el correo. Inténtalo otra vez.",
    });
  }
}

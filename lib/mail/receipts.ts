import "server-only";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

/**
 * Recibos de compra que llegan por correo (Gmail de Ricardo, por IMAP con una
 * contraseña de aplicación de Google). Solo se buscan los asuntos de
 * RECEIPT_SEARCHES; nunca se cambia ni se borra nada del buzón.
 *
 * Variables (solo en el servidor; en Vercel y en .env.local):
 *   GMAIL_IMAP_USER           dirección de Gmail
 *   GMAIL_IMAP_APP_PASSWORD   contraseña de aplicación (16 letras)
 */

/** Búsquedas de Gmail de los recibos que se importan. */
const RECEIPT_SEARCHES = ['subject:"Recibo de Cobardes y Gallinas"'];

const MAX_EMAILS = 25;

export type ReceiptEmail = {
  /** Message-ID del correo (o el UID si no tiene). */
  id: string;
  /** Fecha del correo (AAAA-MM-DD, hora de Madrid). */
  date: string | null;
  subject: string;
  text: string;
};

export class MailNotConfigured extends Error {
  constructor() {
    super("Falta configurar el acceso al correo (GMAIL_IMAP_USER y GMAIL_IMAP_APP_PASSWORD).");
  }
}

export const mailConfigured = () => Boolean(process.env.GMAIL_IMAP_USER && process.env.GMAIL_IMAP_APP_PASSWORD);

const madridDate = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

/** HTML de un correo → texto legible (sin estilos, scripts ni etiquetas). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6]|table|section)>/gi, "\n")
    .replace(/<\/t[dh]>/gi, "\t")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&euro;/gi, "€")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Correos de recibos de los últimos `days` días, del más reciente al más antiguo. */
export async function fetchReceiptEmails(days: number): Promise<ReceiptEmail[]> {
  if (!mailConfigured()) throw new MailNotConfigured();
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: process.env.GMAIL_IMAP_USER!, pass: process.env.GMAIL_IMAP_APP_PASSWORD!.replace(/\s+/g, "") },
    logger: false,
  });
  await client.connect();
  try {
    // «Todos» de Gmail (el nombre cambia con el idioma; se busca por su uso).
    const boxes = await client.list();
    const all = boxes.find((b) => b.specialUse === "\\All")?.path ?? "INBOX";
    const lock = await client.getMailboxLock(all, { readOnly: true });
    try {
      const uids = new Set<number>();
      for (const q of RECEIPT_SEARCHES) {
        const found = await client.search({ gmraw: `${q} newer_than:${days}d` }, { uid: true });
        for (const uid of found || []) uids.add(uid);
      }
      const newest = [...uids].sort((a, b) => b - a).slice(0, MAX_EMAILS);
      if (!newest.length) return [];
      const messages = await client.fetchAll(newest, { uid: true, source: true, internalDate: true }, { uid: true });
      const out: ReceiptEmail[] = [];
      for (const m of messages) {
        if (!m.source) continue;
        const parsed = await simpleParser(m.source);
        const html = typeof parsed.html === "string" ? parsed.html : "";
        const text = (html ? htmlToText(html) : "") || parsed.text?.trim() || "";
        const when = parsed.date ?? (m.internalDate ? new Date(m.internalDate) : null);
        out.push({
          id: parsed.messageId ?? `uid-${m.uid}`,
          date: when ? madridDate(when) : null,
          subject: parsed.subject ?? "",
          text,
        });
      }
      return out.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }
}

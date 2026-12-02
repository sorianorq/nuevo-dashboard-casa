import { importEmailReceipts } from "@/lib/supermarket/email-import";
import { mailConfigured } from "@/lib/mail/receipts";

/**
 * Tarea diaria de Vercel (vercel.json): a las 21:00 de Madrid busca recibos
 * nuevos en el correo y los guarda como compras (lib/supermarket/email-import.ts).
 * Sin sesión (autorizado por Ricardo, 02/12/2026): pública en el proxy, pero
 * solo responde a Vercel, que manda `Authorization: Bearer <CRON_SECRET>`.
 *
 * Vercel programa en UTC y Madrid cambia de hora: hay dos avisos (19:00 y
 * 20:00 UTC) y solo trabaja el que cae a las 21 en Madrid.
 */
export const maxDuration = 300;

/** Días hacia atrás: margen por si algún día falla o un recibo llega tarde. */
const DAYS = 30;

const madridHour = () =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }).format(new Date()));

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false }, { status: 401 });
  }
  const force = new URL(request.url).searchParams.get("ahora") === "1";
  if (!force && madridHour() !== 21) return Response.json({ ok: true, skipped: "no son las 21 en Madrid" });
  if (!mailConfigured()) {
    console.error("Recibos del correo (automático): falta GMAIL_IMAP_USER o GMAIL_IMAP_APP_PASSWORD.");
    return Response.json({ ok: false, error: "correo sin configurar" }, { status: 500 });
  }
  try {
    const r = await importEmailReceipts(DAYS);
    console.log(
      `Recibos del correo (automático): ${r.found} encontrados, ${r.added.length} añadidos, ${r.already} ya estaban, ${r.failed.length} con problemas.`,
    );
    for (const f of r.failed) console.error(`Recibo del ${f.emailDate ?? "?"} no añadido: ${f.problem}`);
    return Response.json({
      ok: true,
      found: r.found,
      added: r.added.length,
      already: r.already,
      failed: r.failed.length,
    });
  } catch (e) {
    console.error("Recibos del correo (automático):", e);
    return Response.json({ ok: false, error: "no se pudo importar" }, { status: 500 });
  }
}

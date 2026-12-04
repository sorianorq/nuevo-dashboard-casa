import { importEmailReceipts } from "@/lib/supermarket/email-import";
import { mailConfigured } from "@/lib/mail/receipts";
import { importAmexFromSumanza } from "@/lib/amex/import";
import { sumanzaConfigured } from "@/lib/amex/sumanza";
import { autoSyncBanks } from "@/lib/data/bank-auto";
import { bankConfigured } from "@/lib/banking/enable-banking";

/**
 * Tarea diaria de Vercel (vercel.json), a las 21:00 de Madrid:
 *  1. recibos nuevos del correo → compras de Supermercado (lib/supermarket/email-import.ts);
 *  2. cargos nuevos de la Amex en Sumanza → lista de la Amex (lib/amex/import.ts);
 *  3. movimientos nuevos de las cuentas conectadas al banco → Movimientos, con
 *     concepto solo si el historial lo deja claro (lib/data/bank-auto.ts;
 *     decisión de Ricardo, 04/12/2026).
 * Va primero el correo: así una compra del Súper pagada con Amex ya tiene su
 * gasto Amex y el cargo de Sumanza se reconoce como repetido.
 *
 * Sin sesión (autorizado por Ricardo, 02/12/2026): pública en el proxy, pero
 * solo responde a Vercel, que manda `Authorization: Bearer <CRON_SECRET>`.
 * Vercel programa en UTC y Madrid cambia de hora: hay dos avisos (19:00 y
 * 20:00 UTC) y solo trabaja el que cae a las 21 en Madrid. `?ahora=1` lo
 * fuerza; `?solo=recibos|amex|bancos` hace solo una parte.
 */
export const maxDuration = 300;

/** Días hacia atrás: margen por si algún día falla o algo llega tarde. */
const DAYS = 30;

const madridHour = () =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }).format(new Date()));

async function receipts() {
  if (!mailConfigured()) {
    console.error("Recibos del correo (automático): falta GMAIL_IMAP_USER o GMAIL_IMAP_APP_PASSWORD.");
    return { ok: false, error: "correo sin configurar" };
  }
  try {
    const r = await importEmailReceipts(DAYS);
    console.log(
      `Recibos del correo (automático): ${r.found} encontrados, ${r.added.length} añadidos, ${r.already} ya estaban, ${r.failed.length} con problemas.`,
    );
    for (const f of r.failed) console.error(`Recibo del ${f.emailDate ?? "?"} no añadido: ${f.problem}`);
    return { ok: true, found: r.found, added: r.added.length, already: r.already, failed: r.failed.length };
  } catch (e) {
    console.error("Recibos del correo (automático):", e);
    return { ok: false, error: "no se pudo importar" };
  }
}

async function amex() {
  if (!sumanzaConfigured()) {
    console.error("Amex desde Sumanza (automático): falta SUMANZA_API_KEY.");
    return { ok: false, error: "Sumanza sin configurar" };
  }
  try {
    const r = await importAmexFromSumanza(DAYS);
    console.log(
      `Amex desde Sumanza (automático): ${r.found} movimientos, ${r.added} añadidos (${r.withConcept} con concepto puesto solo), ${r.already} ya estaban, ${r.refunds.length} devoluciones sin añadir.`,
    );
    for (const f of r.refunds) console.warn(`Devolución de la Amex sin añadir (apúntala a mano): ${f.date} ${f.amount} €`);
    for (const s of r.skipped) console.warn(`Movimiento de la Amex sin añadir: ${s}`);
    return { ok: true, found: r.found, added: r.added, withConcept: r.withConcept, already: r.already, refunds: r.refunds.length };
  } catch (e) {
    console.error("Amex desde Sumanza (automático):", e);
    return { ok: false, error: "no se pudo importar" };
  }
}

async function banks() {
  if (!bankConfigured()) {
    console.error("Bancos (automático): falta ENABLE_BANKING_APP_ID o ENABLE_BANKING_PRIVATE_KEY.");
    return { ok: false, error: "bancos sin configurar" };
  }
  try {
    const accounts = await autoSyncBanks();
    for (const a of accounts) {
      if (a.error) console.error(`Bancos (automático): ${a.account}: ${a.error}`);
      else console.log(`Bancos (automático): ${a.account}: ${a.inserted} movimientos nuevos, ${a.withConcept} con concepto puesto solo.`);
    }
    return {
      ok: accounts.every((a) => !a.error),
      accounts: accounts.length,
      inserted: accounts.reduce((s, a) => s + a.inserted, 0),
      withConcept: accounts.reduce((s, a) => s + a.withConcept, 0),
      failed: accounts.filter((a) => a.error).length,
    };
  } catch (e) {
    console.error("Bancos (automático):", e);
    return { ok: false, error: "no se pudo traer" };
  }
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false }, { status: 401 });
  }
  const params = new URL(request.url).searchParams;
  if (params.get("ahora") !== "1" && madridHour() !== 21) {
    return Response.json({ ok: true, skipped: "no son las 21 en Madrid" });
  }
  const only = params.get("solo");
  const out: Record<string, unknown> = {};
  if (!only || only === "recibos") out.recibos = await receipts();
  if (!only || only === "amex") out.amex = await amex();
  if (!only || only === "bancos") out.bancos = await banks();
  const ok = Object.values(out).every((r) => (r as { ok: boolean }).ok);
  return Response.json({ ok, ...out }, { status: ok ? 200 : 500 });
}

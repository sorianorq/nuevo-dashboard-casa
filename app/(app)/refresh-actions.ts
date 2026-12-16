"use server";

import { refresh } from "next/cache";
import { getDataContext } from "@/lib/data";
import { OWNERS } from "@/lib/balance";
import { bankConfigured } from "@/lib/banking/enable-banking";
import { importAmexFromSumanza } from "@/lib/amex/import";
import { listCards, sumanzaConfigured } from "@/lib/amex/sumanza";
import { syncAllBanks } from "./balances/movements-actions";

export type RefreshResult = {
  /** Movimientos nuevos traídos de los bancos (todas las cuentas conectadas). */
  bankNew: number;
  /** Cargos nuevos de la Amex traídos de Sumanza. */
  amexNew: number;
  /** Última vez que Sumanza leyó la Amex (la API no deja pedirle que lo haga). */
  amexReadAt: string | null;
  /** Lo que no se pudo traer, ya en palabras para el aviso. */
  problems: string[];
};

/**
 * Botón «Actualizar» de la barra de arriba (Ricardo, 16/12/2026): trae ya, sin
 * esperar a la noche, los movimientos nuevos de los bancos (Enable Banking) de
 * los tres Balances y los cargos nuevos de la Amex (Sumanza, últimos 30 días).
 * Después vuelve a pintar la pantalla, que lee de nuevo saldos y deuda. La deuda
 * de la Amex es la última que leyó Sumanza: su API es solo de lectura y no deja
 * pedirle que vuelva a leer la Amex; si lleva más de un día sin hacerlo, se avisa.
 */
export async function refreshEverything(): Promise<RefreshResult> {
  await getDataContext(); // sesión obligatoria
  const out: RefreshResult = { bankNew: 0, amexNew: 0, amexReadAt: null, problems: [] };

  if (bankConfigured()) {
    for (const owner of OWNERS) {
      const res = await syncAllBanks(owner);
      if (!res.ok) {
        if (!/no tiene cuentas conectadas/.test(res.error)) out.problems.push(res.error);
        continue;
      }
      for (const a of res.accounts) {
        if (a.error) out.problems.push(`${a.name}: ${a.error}`);
        else out.bankNew += a.inserted;
      }
    }
  } else {
    out.problems.push("La conexión con los bancos no está configurada.");
  }

  if (sumanzaConfigured()) {
    try {
      out.amexNew = (await importAmexFromSumanza(30)).added;
      out.amexReadAt = (await listCards()).map((c) => c.updatedAt).filter((d): d is string => !!d).sort()[0] ?? null;
    } catch (e) {
      console.error(e);
      out.problems.push("No se pudo leer la Amex.");
    }
  } else {
    out.problems.push("Falta la clave de la Amex.");
  }

  refresh();
  return out;
}

"use server";

import { refresh } from "next/cache";
import { getDataContext } from "@/lib/data";
import { OWNERS } from "@/lib/balance";
import { bankConfigured } from "@/lib/banking/enable-banking";
import { importAmexFromSumanza } from "@/lib/amex/import";
import { sumanzaConfigured } from "@/lib/amex/sumanza";
import { syncAllBanks } from "./balances/movements-actions";

export type RefreshResult = {
  /** Movimientos nuevos traídos de los bancos (todas las cuentas conectadas). */
  bankNew: number;
  /** Cargos nuevos de la Amex traídos de Sumanza. */
  amexNew: number;
  /** Lo que no se pudo traer, ya en palabras para el aviso. */
  problems: string[];
};

/**
 * Botón «Actualizar» de la barra de arriba (Ricardo, 16/12/2026): trae ya, sin
 * esperar a la noche, los movimientos nuevos de los bancos (Enable Banking) de
 * los tres Balances y los cargos nuevos de la Amex (Sumanza, últimos 30 días).
 * Después vuelve a pintar la pantalla, que lee de nuevo saldos y deuda.
 */
export async function refreshEverything(): Promise<RefreshResult> {
  await getDataContext(); // sesión obligatoria
  const out: RefreshResult = { bankNew: 0, amexNew: 0, problems: [] };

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

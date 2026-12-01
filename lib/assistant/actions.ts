"use server";

import { refresh } from "next/cache";
import { assertOwner, getDataContext, setBudgets } from "@/lib/data";
import { isOwner } from "@/lib/balance";

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

/**
 * «Aplicar» una propuesta de presupuesto del asistente. El Balance se valida
 * contra el rol de la sesión; setBudgets comprueba que cada concepto es de
 * ese Balance.
 */
export async function applyBudgetProposal(
  owner: string,
  items: { conceptId: string; amount: number | null }[],
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  try {
    if (
      !isOwner(owner) ||
      !Array.isArray(items) ||
      !items.every((i) => i && isId(i.conceptId) && (i.amount === null || (typeof i.amount === "number" && Number.isFinite(i.amount))))
    ) {
      throw new Error("Datos no válidos.");
    }
    const base = await getDataContext();
    assertOwner(base, owner);
    const count = await setBudgets({ ...base, owner }, items);
    refresh();
    return { ok: true, count };
  } catch (e) {
    console.error(e);
    const message = e instanceof Error ? e.message : "";
    if (/row-level security|permission denied|no permitido/i.test(message)) {
      return { ok: false, error: "Sin permiso para cambiar el presupuesto de ese Balance." };
    }
    return { ok: false, error: message || "No se pudo aplicar." };
  }
}

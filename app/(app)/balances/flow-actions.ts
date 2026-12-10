"use server";

import { saveFlow } from "@/lib/data";
import { isOwner } from "@/lib/balance";

/** Guarda el diagrama del flujo de dinero de un Balance. */
export async function saveFlowAction(
  owner: string,
  doc: unknown,
  baseUpdatedAt: string | null,
): Promise<{ ok: true; updatedAt: string } | { ok: false; conflict?: true; error?: string }> {
  try {
    if (!isOwner(owner)) throw new Error("Balance no válido.");
    if (baseUpdatedAt !== null && (typeof baseUpdatedAt !== "string" || baseUpdatedAt.length > 64)) {
      throw new Error("Datos no válidos.");
    }
    return await saveFlow(owner, doc, baseUpdatedAt);
  } catch (e) {
    console.error(e);
    const message = e instanceof Error ? e.message : "";
    if (/row-level security|permission denied/i.test(message)) {
      return { ok: false, error: "Sin permiso para guardar el diagrama (falta el script 14)." };
    }
    return { ok: false, error: message || "No se pudo guardar." };
  }
}

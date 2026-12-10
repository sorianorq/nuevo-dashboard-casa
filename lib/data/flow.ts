import "server-only";
import { createClient } from "@/lib/supabase/server";
import { FlowDoc, STARTER_FLOW } from "@/lib/flow/model";
import type { Owner } from "@/lib/balance";
import { getSession } from "./session";

const EMPTY_FLOW: FlowDoc = { ...STARTER_FLOW, nodes: [], edges: [] };

/**
 * Flujo de dinero de un Balance: una fila de `money_flow` por Balance (id =
 * casa | ricardo | andrea; script 21) con el diagrama en JSON. Al guardar se comprueba
 * que nadie lo haya cambiado desde que se abrió (updated_at).
 */

export type FlowData = {
  doc: FlowDoc;
  /** null = aún no se ha guardado (se ve el diagrama de partida). */
  updatedAt: string | null;
  /** true si lo guardó por última vez quien lo está viendo (null si no se sabe). */
  updatedByMe: boolean | null;
};

const dbError = (e: { message: string }) => new Error(`Error de base de datos: ${e.message}`);
const missingTable = (m: string) => /money_flow/.test(m) && /does not exist|schema cache/i.test(m);

export async function getFlow(owner: Owner): Promise<FlowData> {
  const session = await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase.from("money_flow").select("data, updated_at, updated_by").eq("id", owner).maybeSingle();
  if (error) {
    if (missingTable(error.message)) throw new Error("Falta ejecutar el script 14 (flujo de dinero).");
    throw dbError(error);
  }
  if (!data) return { doc: owner === "casa" ? STARTER_FLOW : EMPTY_FLOW, updatedAt: null, updatedByMe: null };
  const parsed = FlowDoc.safeParse(data.data);
  return {
    doc: parsed.success ? parsed.data : EMPTY_FLOW,
    updatedAt: String(data.updated_at),
    updatedByMe: data.updated_by ? data.updated_by === session.userId : null,
  };
}

/**
 * Guarda el diagrama. `baseUpdatedAt` es la versión que se abrió: si en la
 * base hay otra, alguien lo cambió entretanto y no se pisa (conflict).
 */
export async function saveFlow(
  owner: Owner,
  doc: unknown,
  baseUpdatedAt: string | null,
): Promise<{ ok: true; updatedAt: string } | { ok: false; conflict: true }> {
  const session = await getSession();
  const parsed = FlowDoc.safeParse(doc);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Diagrama no válido.");
  const supabase = await createClient();
  const now = new Date().toISOString();
  const row = { data: parsed.data, updated_at: now, updated_by: session.userId };

  if (baseUpdatedAt === null) {
    const { error } = await supabase.from("money_flow").insert({ id: owner, ...row });
    if (error) {
      if (/duplicate key/i.test(error.message)) return { ok: false, conflict: true };
      if (/money_flow_id_check/.test(error.message)) throw new Error("Falta ejecutar el script 21 (un flujo por Balance).");
      throw dbError(error);
    }
    return { ok: true, updatedAt: now };
  }
  const { data, error } = await supabase
    .from("money_flow")
    .update(row)
    .eq("id", owner)
    .eq("updated_at", baseUpdatedAt)
    .select("updated_at");
  if (error) throw dbError(error);
  if (!data?.length) return { ok: false, conflict: true };
  return { ok: true, updatedAt: String(data[0].updated_at) };
}

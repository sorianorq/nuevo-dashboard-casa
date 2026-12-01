import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "./session";

/**
 * Conversaciones del asistente (script 20). Cada persona solo ve las suyas
 * (RLS user_id = auth.uid(); aquí además se filtra por el usuario de la
 * sesión). Si el script aún no se ha ejecutado, `AssistantStoreMissing`.
 */

export class AssistantStoreMissing extends Error {
  constructor() {
    super("Falta ejecutar el script 20 (conversaciones del asistente).");
  }
}

export type ConversationSummary = { id: string; title: string; updatedAt: string };
export type StoredConversation = ConversationSummary & { messages: unknown[] };

const MAX_LIST = 50;

function fail(error: { message: string; code?: string }): never {
  if (error.code === "42P01" || error.code === "PGRST205" || /assistant_conversations/.test(error.message)) {
    throw new AssistantStoreMissing();
  }
  throw new Error(`Error de base de datos: ${error.message}`);
}

export async function listConversations(): Promise<ConversationSummary[]> {
  const { userId } = await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assistant_conversations")
    .select("id, title, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(MAX_LIST);
  if (error) fail(error);
  return (data ?? []).map((r) => ({ id: String(r.id), title: String(r.title), updatedAt: String(r.updated_at) }));
}

export async function getConversation(id: string): Promise<StoredConversation | null> {
  const { userId } = await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assistant_conversations")
    .select("id, title, updated_at, messages")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;
  return {
    id: String(data.id),
    title: String(data.title),
    updatedAt: String(data.updated_at),
    messages: Array.isArray(data.messages) ? data.messages : [],
  };
}

/** Crea (sin id) o actualiza una conversación. Devuelve su id. */
export async function saveConversation(input: { id: string | null; title: string; messages: unknown[] }): Promise<string> {
  const { userId } = await getSession();
  const supabase = await createClient();
  const title = input.title.trim().slice(0, 80) || "Conversación";
  if (input.id) {
    const { data, error } = await supabase
      .from("assistant_conversations")
      .update({ messages: input.messages, updated_at: new Date().toISOString() })
      .eq("id", input.id)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();
    if (error) fail(error);
    if (data) return String(data.id);
  }
  const { data, error } = await supabase
    .from("assistant_conversations")
    .insert({ user_id: userId, title, messages: input.messages })
    .select("id")
    .single();
  if (error) fail(error);
  return String(data.id);
}

export async function deleteConversation(id: string): Promise<void> {
  const { userId } = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("assistant_conversations").delete().eq("id", id).eq("user_id", userId);
  if (error) fail(error);
}

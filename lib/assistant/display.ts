import type { BudgetProposal, ChatItem } from "./types";

/**
 * Convierte los mensajes guardados (formato de la API de Claude) en lo que
 * se pinta en el chat: preguntas, respuestas y propuestas de presupuesto.
 * Ignora el pensamiento, las llamadas a herramientas y sus resultados.
 */

type Block = { type?: string; text?: string; id?: string; name?: string; tool_use_id?: string; content?: unknown };

const blocksOf = (content: unknown): Block[] =>
  typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? (content as Block[]) : [];

const CONTEXT_PREFIX = "(Contexto:";

export function toChatItems(messages: unknown[]): ChatItem[] {
  const items: ChatItem[] = [];
  const proposalTools = new Set<string>();
  let assistant: { kind: "assistant"; text: string } | null = null;

  const appendAssistant = (text: string) => {
    if (!assistant) {
      assistant = { kind: "assistant", text: "" };
      items.push(assistant);
    }
    assistant.text += (assistant.text ? "\n\n" : "") + text;
  };

  for (const raw of messages) {
    const m = raw as { role?: string; content?: unknown };
    const blocks = blocksOf(m.content);
    if (m.role === "assistant") {
      for (const b of blocks) {
        if (b.type === "text" && b.text) appendAssistant(b.text);
        if (b.type === "tool_use" && b.name === "proponer_presupuesto" && b.id) proposalTools.add(b.id);
      }
    } else if (m.role === "user") {
      const texts = blocks.filter((b) => b.type === "text" && b.text && !b.text.startsWith(CONTEXT_PREFIX));
      if (texts.length) {
        assistant = null;
        items.push({ kind: "user", text: texts.map((b) => b.text).join("\n") });
      }
      for (const b of blocks) {
        if (b.type !== "tool_result" || !b.tool_use_id || !proposalTools.has(b.tool_use_id)) continue;
        const text = typeof b.content === "string" ? b.content : blocksOf(b.content).map((x) => x.text ?? "").join("");
        try {
          const out = JSON.parse(text) as { mostrada?: boolean; propuesta?: BudgetProposal };
          if (out.mostrada && out.propuesta) {
            assistant = null;
            items.push({ kind: "proposal", proposal: out.propuesta });
          }
        } catch {
          // Resultado con error: no hay propuesta que pintar.
        }
      }
    }
  }
  return items;
}

/** Título de la conversación a partir de la primera pregunta. */
export function titleFrom(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > 60 ? `${t.slice(0, 57)}…` : t;
}

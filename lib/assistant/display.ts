import { ATTACHMENT_MARKER, type Attachment, type BudgetProposal, type ChatItem, type GeneratedFile } from "./types";

/**
 * Convierte los mensajes guardados (formato de la API de Claude) en lo que
 * se pinta en el chat: preguntas, respuestas, propuestas de presupuesto y
 * archivos creados.
 * Ignora el pensamiento, las llamadas a herramientas y sus resultados.
 */

type Block = { type?: string; text?: string; id?: string; name?: string; tool_use_id?: string; content?: unknown };

const blocksOf = (content: unknown): Block[] =>
  typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? (content as Block[]) : [];

const CONTEXT_PREFIX = "(Contexto:";

export function toChatItems(messages: unknown[]): ChatItem[] {
  const items: ChatItem[] = [];
  const proposalTools = new Set<string>();
  const fileTools = new Set<string>();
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
        if (b.type === "tool_use" && b.name === "crear_archivo" && b.id) fileTools.add(b.id);
      }
    } else if (m.role === "user") {
      const texts = blocks.filter(
        (b) => b.type === "text" && b.text && !b.text.startsWith(CONTEXT_PREFIX) && !b.text.startsWith(ATTACHMENT_MARKER),
      );
      const files: { name: string; kind: Attachment["kind"] }[] = [];
      blocks.forEach((b, i) => {
        if (b.type !== "text" || !b.text?.startsWith(ATTACHMENT_MARKER)) return;
        const next = blocks[i + 1];
        const name = b.text.slice(ATTACHMENT_MARKER.length).replace(/\)$/, "");
        files.push({ name, kind: next?.type === "image" ? "image" : /\.pdf$/i.test(name) ? "pdf" : /\.(xlsx|xlsm|xls|ods)$/i.test(name) ? "sheet" : "text" });
      });
      if (texts.length || files.length) {
        assistant = null;
        items.push({ kind: "user", text: texts.map((b) => b.text).join("\n"), ...(files.length ? { files } : {}) });
      }
      for (const b of blocks) {
        if (b.type !== "tool_result" || !b.tool_use_id) continue;
        const text = typeof b.content === "string" ? b.content : blocksOf(b.content).map((x) => x.text ?? "").join("");
        if (fileTools.has(b.tool_use_id)) {
          try {
            const out = JSON.parse(text) as { creado?: boolean; archivo?: string; formato?: GeneratedFile["format"] };
            if (out.creado && out.archivo && out.formato) {
              assistant = null;
              items.push({ kind: "file", file: { toolId: b.tool_use_id, name: out.archivo, format: out.formato } });
            }
          } catch {
            // Resultado con error: no hay archivo.
          }
          continue;
        }
        if (!proposalTools.has(b.tool_use_id)) continue;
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

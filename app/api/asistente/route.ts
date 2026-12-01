import Anthropic from "@anthropic-ai/sdk";
import {
  AssistantStoreMissing,
  deleteConversation,
  getConversation,
  getDataContext,
  listConversations,
  saveConversation,
} from "@/lib/data";
import { OWNER_LABEL, parseBalanceTab } from "@/lib/balance";
import { todayIso } from "@/lib/months";
import { runChat } from "@/lib/assistant/chat";
import { titleFrom, toChatItems } from "@/lib/assistant/display";
import { deleteAttachments, fileIdsIn, MAX_ATTACHMENTS, ownAttachment } from "@/lib/assistant/files";
import type { Attachment, ChatEvent } from "@/lib/assistant/types";

/**
 * Asistente (IA). Ruta y no acción de servidor porque la respuesta llega
 * poco a poco (una línea JSON por evento).
 *   GET               → conversaciones guardadas
 *   GET ?id=…         → una conversación, lista para pintar
 *   POST              → pregunta; responde en streaming y guarda
 *   DELETE ?id=…      → borra una conversación
 * Usuario, rol y Balances salen siempre de la sesión en el servidor.
 */
export const maxDuration = 300;

const MAX_TEXT = 4000;
const MAX_HISTORY_BYTES = 1_500_000;
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

async function session() {
  try {
    return await getDataContext();
  } catch {
    return null;
  }
}
const unauthorized = () => Response.json({ ok: false, error: "Vuelve a entrar en la app." }, { status: 401 });

export async function GET(request: Request) {
  if (!(await session())) return unauthorized();
  const id = new URL(request.url).searchParams.get("id");
  try {
    if (id) {
      if (!isId(id)) return Response.json({ ok: false, error: "Conversación no válida." }, { status: 400 });
      const c = await getConversation(id);
      if (!c) return Response.json({ ok: false, error: "Esa conversación ya no existe." }, { status: 404 });
      return Response.json({ ok: true, id: c.id, title: c.title, items: toChatItems(c.messages) });
    }
    return Response.json({ ok: true, storeReady: true, conversations: await listConversations() });
  } catch (e) {
    if (e instanceof AssistantStoreMissing) return Response.json({ ok: true, storeReady: false, conversations: [] });
    console.error("Asistente (leer):", e);
    return Response.json({ ok: false, error: "No se pudieron leer las conversaciones." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const ctx = await session();
  if (!ctx) return unauthorized();
  const id = new URL(request.url).searchParams.get("id");
  if (!isId(id)) return Response.json({ ok: false, error: "Conversación no válida." }, { status: 400 });
  try {
    // Con la conversación se borran sus archivos adjuntos.
    const c = await getConversation(id);
    await deleteConversation(id);
    if (c) await deleteAttachments(ctx.userId, fileIdsIn(c.messages));
    return Response.json({ ok: true });
  } catch (e) {
    console.error("Asistente (borrar):", e);
    return Response.json({ ok: false, error: "No se pudo borrar." }, { status: 500 });
  }
}

type Body = {
  conversationId?: unknown;
  history?: unknown;
  text?: unknown;
  attachments?: unknown;
  page?: { path?: unknown; balance?: unknown };
};

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ ok: false, error: "Petición no válida." }, { status: 400 });
  }
  const rawIds = Array.isArray(body.attachments) ? body.attachments : [];
  if (rawIds.length > MAX_ATTACHMENTS) return Response.json({ ok: false, error: `Como mucho ${MAX_ATTACHMENTS} archivos por mensaje.` }, { status: 400 });
  const typed = typeof body.text === "string" ? body.text.trim() : "";
  if (typed.length > MAX_TEXT || (!typed && rawIds.length === 0)) {
    return Response.json({ ok: false, error: "Escribe una pregunta (máx. 4.000 caracteres)." }, { status: 400 });
  }
  const text = typed || (rawIds.length === 1 ? "Lee el archivo adjunto y dime qué contiene." : "Lee los archivos adjuntos y dime qué contienen.");

  const tab = parseBalanceTab(body.page?.balance);
  let ctx;
  try {
    ctx = await getDataContext({ balance: tab });
  } catch {
    return unauthorized();
  }
  // Solo archivos que subió esta misma persona.
  const attachments = (await Promise.all(rawIds.map((id) => ownAttachment(ctx.userId, String(id))))).filter(
    (a): a is Attachment => a !== null,
  );
  if (attachments.length !== rawIds.length) {
    return Response.json({ ok: false, error: "Algún archivo ya no está disponible. Vuelve a adjuntarlo." }, { status: 400 });
  }
  const path = typeof body.page?.path === "string" && /^\/[\w\-/]{0,80}$/.test(body.page.path) ? body.page.path : null;
  const pageNote = path ? `está en la pantalla ${path}, mirando el Balance ${OWNER_LABEL[ctx.owner]}` : null;

  // Historial: el guardado manda; sin el script 20, el que trae el navegador.
  let conversationId: string | null = isId(body.conversationId) ? body.conversationId : null;
  let history: unknown[] = [];
  let storeReady = true;
  try {
    if (conversationId) {
      const c = await getConversation(conversationId);
      if (c) history = c.messages;
      else conversationId = null;
    } else {
      await listConversations();
    }
  } catch (e) {
    if (!(e instanceof AssistantStoreMissing)) throw e;
    storeReady = false;
    conversationId = null;
    if (Array.isArray(body.history) && JSON.stringify(body.history).length <= MAX_HISTORY_BYTES) history = body.history;
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: ChatEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      try {
        const messages = await runChat({
          scope: { ctx, today: todayIso(), owners: ctx.allowedOwners },
          history: history as Anthropic.Beta.BetaMessageParam[],
          userText: text,
          attachments,
          pageNote,
          emit,
        });
        let saved = false;
        if (storeReady) {
          try {
            conversationId = await saveConversation({ id: conversationId, title: titleFrom(text), messages });
            saved = true;
          } catch (e) {
            console.error("Asistente (guardar):", e);
          }
        }
        emit({ t: "done", conversationId, saved, history: saved ? null : messages });
      } catch (e) {
        console.error("Asistente:", e);
        const message =
          e instanceof Anthropic.RateLimitError
            ? "Demasiadas preguntas seguidas. Espera un momento y vuelve a intentarlo."
            : e instanceof Anthropic.AuthenticationError
              ? "Falta configurar la clave de Claude en el servidor."
              : e instanceof Anthropic.APIError && (e.status ?? 0) >= 500
                ? "El servicio de IA no responde ahora mismo. Inténtalo en un rato."
                : "No se pudo responder. Inténtalo otra vez.";
        emit({ t: "error", message });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

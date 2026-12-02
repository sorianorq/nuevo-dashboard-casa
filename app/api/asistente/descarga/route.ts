import { getConversation, getDataContext } from "@/lib/data";
import { buildFile } from "@/lib/assistant/documents";

/**
 * Descarga de un archivo creado por el asistente: GET ?c=<conversación>&t=<id de la llamada>.
 * El archivo no se guarda: se vuelve a construir con el contenido que quedó en
 * la conversación (que solo puede leer su dueño: RLS de assistant_conversations).
 */
const isConv = (v: string | null): v is string => !!v && /^[0-9a-f-]{36}$/i.test(v);
const isTool = (v: string | null): v is string => !!v && /^[A-Za-z0-9_-]{5,100}$/.test(v);

export async function GET(request: Request) {
  try {
    await getDataContext();
  } catch {
    return new Response("Vuelve a entrar en la app.", { status: 401 });
  }
  const url = new URL(request.url);
  const c = url.searchParams.get("c");
  const t = url.searchParams.get("t");
  if (!isConv(c) || !isTool(t)) return new Response("Enlace no válido.", { status: 400 });

  const conv = await getConversation(c).catch(() => null);
  if (!conv) return new Response("Esa conversación ya no existe.", { status: 404 });
  let input: unknown = null;
  for (const m of conv.messages as { role?: string; content?: unknown }[]) {
    if (m.role !== "assistant" || !Array.isArray(m.content)) continue;
    const b = (m.content as { type?: string; id?: string; name?: string; input?: unknown }[]).find(
      (x) => x.type === "tool_use" && x.id === t && x.name === "crear_archivo",
    );
    if (b) input = b.input;
  }
  if (!input) return new Response("Ese archivo no está en la conversación.", { status: 404 });

  try {
    const f = await buildFile(input);
    const ascii = f.name.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/"/g, "");
    return new Response(Buffer.from(f.bytes), {
      headers: {
        "Content-Type": f.mime,
        "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    console.error("Asistente (descarga):", e);
    return new Response("No se pudo crear el archivo.", { status: 500 });
  }
}

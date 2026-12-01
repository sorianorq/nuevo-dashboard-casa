import { getSession } from "@/lib/data";
import { AttachmentError, deleteAttachments, isFileId, uploadAttachment } from "@/lib/assistant/files";

/**
 * Adjuntar un archivo al chat del asistente: se sube a la Files API de
 * Claude y se devuelve su id, que viaja con la siguiente pregunta.
 * DELETE ?id=… lo quita (si se descarta antes de enviarlo).
 */
export const maxDuration = 60;

async function userId() {
  try {
    return (await getSession()).userId;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const uid = await userId();
  if (!uid) return Response.json({ ok: false, error: "Vuelve a entrar en la app." }, { status: 401 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ ok: false, error: "Archivo no válido." }, { status: 400 });
    const attachment = await uploadAttachment(uid, file);
    return Response.json({ ok: true, attachment });
  } catch (e) {
    if (e instanceof AttachmentError) return Response.json({ ok: false, error: e.message }, { status: 400 });
    console.error("Adjuntar archivo:", e);
    return Response.json({ ok: false, error: "No se pudo subir el archivo. Inténtalo otra vez." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const uid = await userId();
  if (!uid) return Response.json({ ok: false, error: "Vuelve a entrar en la app." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!isFileId(id)) return Response.json({ ok: false, error: "Archivo no válido." }, { status: 400 });
  await deleteAttachments(uid, [id]);
  return Response.json({ ok: true });
}

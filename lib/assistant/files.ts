import "server-only";
import Anthropic, { toFile } from "@anthropic-ai/sdk";
import type { Attachment } from "./types";

/**
 * Archivos adjuntos del asistente: se suben a la Files API de Claude y la
 * conversación guarda solo su id. El nombre del archivo en Anthropic lleva
 * delante el usuario de la sesión (`<userId>__nombre`), para comprobar que
 * nadie usa en su chat un archivo que subió otra persona.
 */

/** Límite de Vercel para el cuerpo de una petición: 4,5 MB. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_ATTACHMENTS = 5;
const MAX_TEXT_CHARS = 400_000;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const TEXT_EXT = /\.(csv|txt|tsv|json|md)$/i;

let client: Anthropic | null = null;
const api = () => (client ??= new Anthropic());

export const isFileId = (v: unknown): v is string => typeof v === "string" && /^file_[A-Za-z0-9]{8,64}$/.test(v);

const prefix = (userId: string) => `${userId}__`;
const cleanName = (name: string) => name.replace(/[\\/\u0000-\u001f]/g, "_").trim().slice(0, 120) || "archivo";

/** Texto de un archivo: UTF-8 o, si no lo es (CSV de bancos), Windows-1252. */
function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export class AttachmentError extends Error {}

export async function uploadAttachment(userId: string, file: File): Promise<Attachment> {
  const name = cleanName(file.name);
  if (file.size === 0) throw new AttachmentError(`«${name}» está vacío.`);
  if (file.size > MAX_FILE_BYTES) throw new AttachmentError(`«${name}» pasa de 4 MB.`);
  const bytes = await file.arrayBuffer();

  let kind: Attachment["kind"];
  let upload: { data: ArrayBuffer | string; type: string };
  if (IMAGE_TYPES.includes(file.type)) {
    kind = "image";
    upload = { data: bytes, type: file.type };
  } else if (file.type === "application/pdf" || /\.pdf$/i.test(name)) {
    kind = "pdf";
    upload = { data: bytes, type: "application/pdf" };
  } else if (file.type.startsWith("text/") || file.type === "application/json" || TEXT_EXT.test(name)) {
    kind = "text";
    const text = decodeText(bytes);
    if (text.length > MAX_TEXT_CHARS) throw new AttachmentError(`«${name}» tiene demasiado texto.`);
    upload = { data: text, type: "text/plain" };
  } else if (/\.(xlsx?|ods|numbers)$/i.test(name)) {
    throw new AttachmentError(`Las hojas de cálculo no se pueden leer directamente: guarda «${name}» como CSV o PDF.`);
  } else {
    throw new AttachmentError(`«${name}» no es un tipo admitido (fotos, PDF, CSV o texto).`);
  }

  const meta = await api().files.upload({
    file: await toFile(
      typeof upload.data === "string" ? new TextEncoder().encode(upload.data) : new Uint8Array(upload.data),
      `${prefix(userId)}${name}`,
      { type: upload.type },
    ),
  });
  return { id: meta.id, name, kind };
}

/** ¿Es un archivo subido por este usuario? Devuelve su tipo, o null. */
export async function ownAttachment(userId: string, id: string): Promise<Attachment | null> {
  if (!isFileId(id)) return null;
  try {
    const meta = await api().files.retrieveMetadata(id);
    if (!meta.filename.startsWith(prefix(userId))) return null;
    const kind: Attachment["kind"] = meta.mime_type.startsWith("image/")
      ? "image"
      : meta.mime_type === "application/pdf"
        ? "pdf"
        : "text";
    return { id, name: meta.filename.slice(prefix(userId).length), kind };
  } catch {
    return null;
  }
}

/** Borra archivos del usuario (los que no sean suyos se ignoran). */
export async function deleteAttachments(userId: string, ids: string[]): Promise<void> {
  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      if (!(await ownAttachment(userId, id))) return;
      await api().files.delete(id).catch((e) => console.error("Borrar adjunto:", e));
    }),
  );
}

/** Ids de archivos que aparecen en los mensajes de una conversación. */
export function fileIdsIn(messages: unknown[]): string[] {
  const ids: string[] = [];
  for (const m of messages) {
    const content = (m as { content?: unknown }).content;
    if (!Array.isArray(content)) continue;
    for (const b of content as { source?: { type?: string; file_id?: unknown } }[]) {
      if (b.source?.type === "file" && isFileId(b.source.file_id)) ids.push(b.source.file_id);
    }
  }
  return ids;
}

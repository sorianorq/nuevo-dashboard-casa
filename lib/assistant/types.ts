/**
 * Tipos del asistente compartidos entre servidor y navegador (sin datos).
 */

export type BudgetProposalItem = {
  conceptId: string;
  name: string;
  group: string | null;
  /** Presupuesto actual al mes (null = sin presupuesto). */
  before: number | null;
  /** Propuesto (null = quitar el presupuesto). */
  after: number | null;
};

export type BudgetProposal = {
  /** Balance al que se aplica: casa | andrea | ricardo. */
  owner: string;
  ownerLabel: string;
  summary: string;
  items: BudgetProposalItem[];
};

/** Archivo adjunto (subido a la Files API de Claude). */
export type Attachment = { id: string; name: string; kind: "image" | "pdf" | "sheet" | "text" };

/** Texto que precede a cada adjunto en el mensaje (y con el que se reconoce al pintarlo). */
export const ATTACHMENT_MARKER = "(Archivo adjunto: ";

/** Archivo creado por el asistente (se descarga con /api/asistente/descarga?c=…&t=toolId). */
export type GeneratedFile = { toolId: string; name: string; format: "xlsx" | "docx" | "pdf" };

/** Lo que se pinta en el chat. */
export type ChatItem =
  | { kind: "user"; text: string; files?: { name: string; kind: Attachment["kind"] }[] }
  | { kind: "assistant"; text: string }
  | { kind: "proposal"; proposal: BudgetProposal }
  | { kind: "file"; file: GeneratedFile };

/** Eventos que el servidor manda mientras responde (una línea JSON cada uno). */
export type ChatEvent =
  | { t: "text"; v: string }
  | { t: "status"; v: string }
  | { t: "proposal"; proposal: BudgetProposal }
  | { t: "file"; file: GeneratedFile }
  | { t: "done"; conversationId: string | null; saved: boolean; history: unknown[] | null }
  | { t: "error"; message: string };

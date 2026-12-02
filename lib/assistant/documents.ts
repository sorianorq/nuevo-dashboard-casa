import "server-only";
import { z } from "zod";
import * as XLSX from "xlsx";
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import pdfmake from "pdfmake";
import vfsFonts from "pdfmake/build/vfs_fonts";

/**
 * Archivos que genera el asistente (Excel, Word y PDF). Claude manda el
 * contenido con la herramienta crear_archivo; el archivo se construye aquí.
 * No se guarda en ningún sitio: la conversación conserva ese contenido y la
 * descarga (/api/asistente/descarga) lo vuelve a construir cada vez.
 */

export const FILE_FORMATS = ["xlsx", "docx", "pdf"] as const;
export type FileFormat = (typeof FILE_FORMATS)[number];

const cell = z.union([z.string().max(2000), z.number(), z.null()]);
const row = z.array(cell).max(60);

export const FileSpec = z
  .object({
    formato: z.enum(FILE_FORMATS).describe("xlsx = Excel, docx = Word, pdf = PDF"),
    nombre: z.string().min(1).max(80).describe("Nombre del archivo, sin extensión (p. ej. «Presupuesto Casa 2027»)"),
    titulo: z.string().max(200).optional().describe("Word y PDF: título grande al principio del documento"),
    hojas: z
      .array(
        z.object({
          nombre: z.string().min(1).max(31).describe("Nombre de la pestaña (máx. 31 caracteres)"),
          filas: z
            .array(row)
            .max(5000)
            .describe("Filas de la hoja; la primera suele ser la cabecera. Números como número (sin «€» ni puntos de miles) para poder sumarlos"),
          anchos: z.array(z.number().min(4).max(80)).max(60).optional().describe("Ancho de cada columna en caracteres (opcional)"),
        }),
      )
      .min(1)
      .max(10)
      .optional()
      .describe("Solo Excel: las hojas del libro"),
    bloques: z
      .array(
        z.object({
          tipo: z.enum(["titulo", "subtitulo", "parrafo", "lista", "tabla"]),
          texto: z.string().max(10000).optional().describe("titulo, subtitulo y parrafo. **negrita** permitida"),
          elementos: z.array(z.string().max(2000)).max(200).optional().describe("lista: cada viñeta"),
          filas: z.array(row).max(1000).optional().describe("tabla: la primera fila es la cabecera"),
        }),
      )
      .max(400)
      .optional()
      .describe("Solo Word y PDF: el contenido en orden"),
  })
  .superRefine((s, ctx) => {
    if (s.formato === "xlsx" && !s.hojas?.length) ctx.addIssue({ code: "custom", path: ["hojas"], message: "Un Excel necesita al menos una hoja." });
    if (s.formato !== "xlsx" && !s.bloques?.length) ctx.addIssue({ code: "custom", path: ["bloques"], message: "Un Word o PDF necesita contenido en «bloques»." });
    s.bloques?.forEach((b, i) => {
      const ok = b.tipo === "lista" ? !!b.elementos?.length : b.tipo === "tabla" ? !!b.filas?.length : !!b.texto?.trim();
      if (!ok) ctx.addIssue({ code: "custom", path: ["bloques", i], message: `Bloque «${b.tipo}» vacío.` });
    });
  });
export type FileSpec = z.infer<typeof FileSpec>;

const MIME: Record<FileFormat, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
};

export const fileNameOf = (s: Pick<FileSpec, "nombre" | "formato">) =>
  `${s.nombre.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "archivo"}.${s.formato}`;

// Colores de la paleta «Grafito y lima» (tokens de globals.css): tinta, lima suave
// para la cabecera de las tablas y lima para la marca bajo el título del PDF.
const BRAND = "0B0B0C";
const HEAD_FILL = "EFF7DC";
const LIME = "C7F26B";

/** Número de una celda de tabla (Word/PDF) en formato español, con punto de miles siempre (es-ES no lo pone en 4 cifras). */
const cellText = (v: string | number | null) =>
  v === null ? "" : typeof v === "number" ? v.toLocaleString("es-ES", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2, useGrouping: "always" }) : v;

/** «texto con **negrita**» → trozos. */
const runsOf = (text: string) =>
  text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((t) => (t.startsWith("**") && t.endsWith("**") ? { text: t.slice(2, -2), bold: true } : { text: t, bold: false }));

/** ¿Va alineada a la derecha? Números e importes escritos como texto («1.234,56 €», «12 %»). */
const isAmount = (v: string | number | null) =>
  typeof v === "number" || (typeof v === "string" && /^[-−+]?\s*[\d.]+(,\d+)?\s*(€|%)?$/.test(v.replace(/\*\*/g, "").trim()));

const widthOf = (rows: (string | number | null)[][]) => Math.max(0, ...rows.map((r) => r.length));

// --- Excel ------------------------------------------------------------------

function buildXlsx(s: FileSpec): Uint8Array {
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();
  for (const h of s.hojas ?? []) {
    let name = h.nombre.replace(/[[\]:*?/\\]/g, " ").trim().slice(0, 31) || "Hoja";
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${name.slice(0, 27)} (${n})`;
    used.add(name.toLowerCase());
    const ws = XLSX.utils.aoa_to_sheet(h.filas.map((r) => r.map((v) => (v === null ? null : v))));
    // Importes con decimales: 1.234,56 (Excel pone el separador según el idioma).
    for (const [addr, c] of Object.entries(ws)) {
      if (addr.startsWith("!")) continue;
      const v = (c as XLSX.CellObject).v;
      if (typeof v === "number" && !Number.isInteger(v)) (c as XLSX.CellObject).z = "#,##0.00";
    }
    const cols = widthOf(h.filas);
    ws["!cols"] = Array.from({ length: cols }, (_, i) => ({
      wch:
        h.anchos?.[i] ??
        Math.min(50, Math.max(8, ...h.filas.slice(0, 500).map((r) => cellText(r[i] ?? null).length + 2))),
    }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx", compression: true }) as Uint8Array;
}

// --- Word -------------------------------------------------------------------

function docxParagraph(text: string, opts: { heading?: (typeof HeadingLevel)[keyof typeof HeadingLevel]; bullet?: boolean } = {}) {
  return new Paragraph({
    heading: opts.heading,
    bullet: opts.bullet ? { level: 0 } : undefined,
    spacing: { after: 120 },
    children: runsOf(text).map((r) => new TextRun({ text: r.text, bold: r.bold })),
  });
}

function docxTable(rows: (string | number | null)[][]) {
  const cols = widthOf(rows);
  const border = { style: BorderStyle.SINGLE, size: 4, color: "E8E8E6" };
  // A4 menos márgenes (en twips); columnas iguales para que Word, Pages y LibreOffice la pinten igual.
  const full = 9026;
  return new Table({
    width: { size: full, type: WidthType.DXA },
    columnWidths: Array.from({ length: cols }, () => Math.floor(full / Math.max(1, cols))),
    layout: TableLayoutType.FIXED,
    borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
    rows: rows.map(
      (r, i) =>
        new TableRow({
          tableHeader: i === 0,
          children: Array.from({ length: cols }, (_, j) => {
            const v = r[j] ?? null;
            return new TableCell({
              width: { size: Math.floor(full / Math.max(1, cols)), type: WidthType.DXA },
              shading: i === 0 ? { type: ShadingType.CLEAR, color: "auto", fill: HEAD_FILL } : undefined,
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
              children: [
                new Paragraph({
                  alignment: isAmount(v) ? AlignmentType.RIGHT : AlignmentType.LEFT,
                  children: runsOf(cellText(v)).map((r) => new TextRun({ text: r.text, bold: i === 0 || r.bold })),
                }),
              ],
            });
          }),
        }),
    ),
  });
}

async function buildDocx(s: FileSpec): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];
  if (s.titulo) children.push(docxParagraph(s.titulo, { heading: HeadingLevel.TITLE }));
  for (const b of s.bloques ?? []) {
    if (b.tipo === "titulo") children.push(docxParagraph(b.texto!, { heading: HeadingLevel.HEADING_1 }));
    else if (b.tipo === "subtitulo") children.push(docxParagraph(b.texto!, { heading: HeadingLevel.HEADING_2 }));
    else if (b.tipo === "parrafo") for (const p of b.texto!.split(/\n{2,}/)) children.push(docxParagraph(p.trim()));
    else if (b.tipo === "lista") for (const e of b.elementos!) children.push(docxParagraph(e, { bullet: true }));
    else {
      children.push(docxTable(b.filas!));
      children.push(new Paragraph({ text: "" }));
    }
  }
  const doc = new Document({
    creator: "Finanzas Casa",
    title: s.titulo ?? s.nombre,
    styles: {
      default: { document: { run: { font: "Calibri", size: 22 } } },
      paragraphStyles: [
        { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", run: { size: 40, bold: true, color: BRAND }, paragraph: { spacing: { after: 240 } } },
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", run: { size: 30, bold: true, color: "0B0B0C" }, paragraph: { spacing: { before: 240, after: 120 } } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", run: { size: 25, bold: true, color: BRAND }, paragraph: { spacing: { before: 200, after: 100 } } },
      ],
    },
    sections: [{ children }],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

// --- PDF --------------------------------------------------------------------

let pdfReady = false;
function pdfEngine() {
  if (!pdfReady) {
    // Fuentes desde la copia incluida en pdfmake (sin leer del disco).
    for (const [name, b64] of Object.entries(vfsFonts as Record<string, string>)) {
      pdfmake.sharedVirtualfs.writeFileSync(name, Buffer.from(b64, "base64"));
    }
    pdfmake.setFonts({
      Roboto: { normal: "Roboto-Regular.ttf", bold: "Roboto-Medium.ttf", italics: "Roboto-Italic.ttf", bolditalics: "Roboto-MediumItalic.ttf" },
    });
    // Nada de imágenes ni recursos externos o del disco.
    pdfmake.setUrlAccessPolicy(() => false);
    pdfmake.setLocalAccessPolicy(() => false);
    pdfReady = true;
  }
  return pdfmake;
}

type PdfNode = Record<string, unknown> | string;

const pdfText = (text: string) => runsOf(text).map((r) => (r.bold ? { text: r.text, bold: true } : r.text));

function pdfTable(rows: (string | number | null)[][]): PdfNode {
  const cols = widthOf(rows);
  return {
    margin: [0, 4, 0, 10],
    table: {
      headerRows: 1,
      widths: Array.from({ length: cols }, (_, j) => (rows.slice(1).some((r) => r[j] != null && isAmount(r[j])) ? "auto" : "*")),
      body: rows.map((r, i) =>
        Array.from({ length: cols }, (_, j) => {
          const v = r[j] ?? null;
          return {
            text: pdfText(cellText(v)),
            bold: i === 0,
            alignment: isAmount(v) ? "right" : "left",
            fillColor: i === 0 ? `#${HEAD_FILL}` : undefined,
          };
        }),
      ),
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0,
      hLineColor: () => "#E8E8E6",
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
  };
}

async function buildPdf(s: FileSpec): Promise<Uint8Array> {
  const content: PdfNode[] = [];
  if (s.titulo) {
    content.push({ text: s.titulo, style: "title" });
    content.push({ canvas: [{ type: "rect", x: 0, y: 0, w: 36, h: 4, r: 2, color: `#${LIME}` }], margin: [0, 0, 0, 14] });
  }
  for (const b of s.bloques ?? []) {
    if (b.tipo === "titulo") content.push({ text: pdfText(b.texto!), style: "h1" });
    else if (b.tipo === "subtitulo") content.push({ text: pdfText(b.texto!), style: "h2" });
    else if (b.tipo === "parrafo") for (const p of b.texto!.split(/\n{2,}/)) content.push({ text: pdfText(p.trim()), margin: [0, 0, 0, 6] });
    else if (b.tipo === "lista") content.push({ ul: b.elementos!.map((e) => ({ text: pdfText(e) })), margin: [0, 0, 0, 8] });
    else content.push(pdfTable(b.filas!));
  }
  const doc = pdfEngine().createPdf({
    info: { title: s.titulo ?? s.nombre, creator: "Finanzas Casa" },
    pageSize: "A4",
    pageMargins: [48, 48, 48, 56],
    defaultStyle: { font: "Roboto", fontSize: 10, lineHeight: 1.25, color: "#0B0B0C" },
    styles: {
      title: { fontSize: 20, bold: true, color: `#${BRAND}`, margin: [0, 0, 0, 8] },
      h1: { fontSize: 14, bold: true, margin: [0, 12, 0, 6] },
      h2: { fontSize: 12, bold: true, color: `#${BRAND}`, margin: [0, 10, 0, 4] },
    },
    footer: (page: number, pages: number) => ({ text: `${page} / ${pages}`, alignment: "center", fontSize: 8, color: "#5E6066", margin: [0, 16, 0, 0] }),
    content,
  } as never);
  return new Uint8Array(await doc.getBuffer());
}

/** Construye el archivo. Lanza un error si el contenido no es válido. */
export async function buildFile(input: unknown): Promise<{ name: string; mime: string; bytes: Uint8Array; format: FileFormat }> {
  const s = FileSpec.parse(input);
  const bytes = s.formato === "xlsx" ? buildXlsx(s) : s.formato === "docx" ? await buildDocx(s) : await buildPdf(s);
  return { name: fileNameOf(s), mime: MIME[s.formato], bytes, format: s.formato };
}

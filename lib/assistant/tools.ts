import "server-only";
import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import {
  assertOwner,
  getBalance,
  getBudget,
  getSupermarket,
  listAccounts,
  listConcepts,
  listTransactions,
  type DataContext,
} from "@/lib/data";
import { OWNER_LABEL, type Owner } from "@/lib/balance";
import { FLOWS } from "@/lib/labels";
import { round2 } from "@/lib/calc/balance";
import { ymOf } from "@/lib/months";
import type { BudgetProposal } from "./types";
import { buildFile, FileSpec } from "./documents";

/**
 * Herramientas del asistente. Todas leen con el DataContext de la sesión
 * (lib/data aplica Balance y rol); ninguna guarda nada. La única que
 * «cambia» algo, proponer_presupuesto, solo prepara una propuesta que la
 * persona aplica con un botón.
 */

const MAX_ROWS = 200;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha AAAA-MM-DD");
const year = z.number().int().min(2000).max(2100);
const month = z.number().int().min(1).max(12);

type ToolDef = {
  name: string;
  description: string;
  schema: z.ZodType;
  run: (input: never) => Promise<unknown>;
};

/** Contexto del asistente: la sesión y los Balances que puede ver. */
export type AssistantScope = { ctx: DataContext; today: string; owners: Owner[] };

const elapsedFor = (y: number, today: string) => {
  const now = ymOf(today);
  return y < now.year ? 12 : y > now.year ? 0 : now.month;
};

const r2 = (v: number | null | undefined) => (v === null || v === undefined ? null : round2(v));

export function buildTools(scope: AssistantScope, onProposal: (p: BudgetProposal) => void) {
  const { owners, today } = scope;
  const balance = z.enum(owners as [Owner, ...Owner[]]);
  const ctxFor = (owner: Owner): DataContext => {
    assertOwner(scope.ctx, owner);
    return { ...scope.ctx, owner };
  };

  const defs: ToolDef[] = [
    {
      name: "hoja_balance",
      description:
        "Hoja anual de un Balance (como la pantalla Balances): por concepto, el importe real de cada mes (enero..diciembre; null = sin dato o mes futuro) y su presupuesto al mes; totales de Ingresos, Gastos, Inversión y el resultado. Úsala para comparar meses, ver tendencias o el gasto de un concepto en el año.",
      schema: z.object({ balance, anio: year }),
      run: async ({ balance: owner, anio }: { balance: Owner; anio: number }) => {
        const sheet = await getBalance(ctxFor(owner), anio, elapsedFor(anio, today));
        const walk = (rows: typeof sheet.blocks[number]["rows"], group: string | null): unknown[] =>
          rows.flatMap((r) =>
            r.kind === "subtotal"
              ? [
                  { grupo: r.name, real_total_grupo: r.real.map(r2) },
                  ...walk(r.children, r.name),
                ]
              : [
                  {
                    concepto_id: r.id,
                    concepto: r.name,
                    grupo: group,
                    tipo: r.kind === "manual" ? "manual" : "enlazado",
                    archivado: r.archived || undefined,
                    real: r.real.map(r2),
                    presupuesto_mes: r.budget.find((b) => b !== null) ?? null,
                  },
                ],
          );
        return {
          balance: OWNER_LABEL[owner],
          anio,
          meses_con_datos: sheet.monthsElapsed,
          bloques: sheet.blocks.map((b) => ({
            bloque: b.section === "ahorro" ? "inversion" : b.section,
            total_real: b.total.real.map(r2),
            total_presupuesto: b.total.budget.map(r2),
            filas: walk(b.rows, null),
          })),
          aportaciones: sheet.contributions && { que_es: sheet.contributions.label, real: sheet.contributions.real.map(r2) },
          resultado_real: sheet.result.real.map(r2),
        };
      },
    },
    {
      name: "resumen_mes",
      description:
        "Resumen de un mes de un Balance: ingresos, gastos, inversión, aportaciones a Casa, resultado y gasto por concepto con su presupuesto.",
      schema: z.object({ balance, anio: year, mes: month }),
      run: async ({ balance: owner, anio, mes }: { balance: Owner; anio: number; mes: number }) => {
        const sheet = await getBalance(ctxFor(owner), anio, elapsedFor(anio, today));
        const m = mes - 1;
        const total = (section: string) => r2(sheet.blocks.find((b) => b.section === section)?.total.real[m]);
        return {
          balance: OWNER_LABEL[owner],
          mes: `${anio}-${String(mes).padStart(2, "0")}`,
          ingresos: total("ingresos"),
          gastos: total("gastos"),
          inversion: total("ahorro"),
          aportaciones: sheet.contributions && { que_es: sheet.contributions.label, importe: r2(sheet.contributions.real[m]) },
          resultado: r2(sheet.result.real[m]),
          gasto_por_concepto: (sheet.blocks.find((b) => b.section === "gastos")?.rows ?? [])
            .flatMap((r) => (r.kind === "subtotal" ? r.children.map((c) => ({ c, grupo: r.name as string | null })) : [{ c: r, grupo: null }]))
            .filter(({ c }) => c.real[m] || c.budget[m] !== null)
            .map(({ c, grupo }) => ({ concepto: c.name, grupo, gastado: r2(c.real[m]), presupuesto: c.budget[m] })),
        };
      },
    },
    {
      name: "presupuesto_mes",
      description:
        "Presupuesto de un Balance para un mes (como la pantalla Presupuesto): cada concepto de Gastos e Inversión con lo gastado ese mes, su presupuesto fijo al mes y la media de los 6 meses cerrados anteriores; además la nómina o ingresos del mes como referencia. El presupuesto es un importe fijo al mes por concepto, igual todos los meses.",
      schema: z.object({ balance, anio: year, mes: month }),
      run: async ({ balance: owner, anio, mes }: { balance: Owner; anio: number; mes: number }) => {
        const b = await getBudget(ctxFor(owner), { year: anio, month: mes }, today);
        return {
          balance: OWNER_LABEL[owner],
          mes_en_curso: b.isCurrentMonth,
          dia_del_mes: b.day || undefined,
          referencia_ingresos: b.income,
          conceptos: b.lines.map((l) => ({
            concepto_id: l.conceptId,
            concepto: l.name,
            bloque: l.section === "ahorro" ? "inversion" : l.section,
            grupo: l.parentName,
            gastado: l.spent,
            presupuesto_mes: l.budget,
            media_6_meses: l.average,
            archivado: l.archived || undefined,
          })),
        };
      },
    },
    {
      name: "buscar_movimientos",
      description: `Movimientos del banco de un Balance, del más reciente al más antiguo, con filtros. «texto» busca palabras sueltas en la descripción (todas, en cualquier orden, sin acentos). Sin «tipo» se excluyen las liquidaciones de la Amex. Devuelve el número total, las sumas de ingresos y gastos que cuentan (flujo normal) y hasta ${MAX_ROWS} movimientos.`,
      schema: z.object({
        balance,
        texto: z.string().max(120).optional(),
        desde: date.optional(),
        hasta: date.optional(),
        concepto_id: z.string().optional().describe("id de concepto, o «sin» para los que no tienen concepto"),
        tipo: z.enum(["ingreso", "gasto", "no-cuenta"]).optional(),
        limite: z.number().int().min(1).max(MAX_ROWS).optional(),
      }),
      run: async (i: {
        balance: Owner;
        texto?: string;
        desde?: string;
        hasta?: string;
        concepto_id?: string;
        tipo?: "ingreso" | "gasto" | "no-cuenta";
        limite?: number;
      }) => {
        const ctx = ctxFor(i.balance);
        const [rows, concepts, accounts] = await Promise.all([
          listTransactions(ctx, { ym: null, q: i.texto, from: i.desde, to: i.hasta, concept: i.concepto_id, type: i.tipo }),
          listConcepts(ctx, i.balance),
          listAccounts(ctx, i.balance),
        ]);
        const conceptName = new Map(concepts.map((c) => [c.id, c.name]));
        const accountName = new Map(accounts.map((a) => [a.id, a.name]));
        const normal = rows.filter((r) => r.flow === "normal");
        const limit = i.limite ?? 60;
        return {
          balance: OWNER_LABEL[i.balance],
          total: rows.length,
          suma_ingresos: round2(normal.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0)),
          suma_gastos: round2(normal.filter((r) => r.amount < 0).reduce((s, r) => s - r.amount, 0)),
          mostrados: Math.min(limit, rows.length),
          movimientos: rows.slice(0, limit).map((r) => ({
            fecha: r.date,
            descripcion: r.description,
            importe: r.amount,
            concepto: r.conceptId ? (conceptName.get(r.conceptId) ?? "(otro)") : null,
            cuenta: r.accountId ? (accountName.get(r.accountId) ?? null) : null,
            flujo: r.flow === "normal" ? undefined : FLOWS[r.flow],
            nota: r.note ?? undefined,
          })),
        };
      },
    },
    {
      name: "supermercado_mes",
      description:
        "Compras de Supermercado de un mes (compartido, no depende del Balance): gasto, número de compras, ticket medio, gasto por categoría frente a la media de 12 meses y por tienda.",
      schema: z.object({ anio: year, mes: month }),
      run: async ({ anio, mes }: { anio: number; mes: number }) => {
        const s = await getSupermarket({ year: anio, month: mes }, today);
        return {
          resumen: s.summary,
          compras: s.count,
          ticket_medio: r2(s.averageTicket),
          por_categoria: s.categories,
          por_tienda: s.stores,
        };
      },
    },
    {
      name: "proponer_presupuesto",
      description:
        "Enseña a la persona una propuesta de presupuesto (importe fijo al mes por concepto de Gastos o Inversión) con un botón «Aplicar». NO guarda nada: solo se guarda si la persona pulsa Aplicar. Antes, consulta presupuesto_mes para tener los concepto_id y las cifras. importe = null quita el presupuesto de ese concepto. Incluye solo los conceptos que cambian.",
      schema: z.object({
        balance,
        resumen: z.string().min(1).max(400).describe("Una o dos frases: qué cambia y por qué"),
        cambios: z
          .array(z.object({ concepto_id: z.string(), importe: z.number().min(0).max(1e6).nullable() }))
          .min(1)
          .max(150),
      }),
      run: async (i: {
        balance: Owner;
        resumen: string;
        cambios: { concepto_id: string; importe: number | null }[];
      }) => {
        const ctx = ctxFor(i.balance);
        const now = ymOf(today);
        const budget = await getBudget(ctx, now, today);
        const lines = new Map(budget.lines.map((l) => [l.conceptId, l]));
        const unknown = i.cambios.filter((c) => !lines.has(c.concepto_id)).map((c) => c.concepto_id);
        if (unknown.length) {
          throw new Error(
            `Estos concepto_id no son conceptos de Gastos o Inversión de ${OWNER_LABEL[i.balance]}: ${unknown.join(", ")}. Consulta presupuesto_mes.`,
          );
        }
        const seen = new Set<string>();
        const items = i.cambios
          .filter((c) => !seen.has(c.concepto_id) && seen.add(c.concepto_id))
          .map((c) => {
            const l = lines.get(c.concepto_id)!;
            return {
              conceptId: l.conceptId,
              name: l.name,
              group: l.parentName,
              before: l.budget,
              after: c.importe === null ? null : round2(c.importe),
            };
          })
          .filter((it) => it.before !== it.after);
        if (!items.length) return { mostrada: false, motivo: "Ningún importe cambia respecto al presupuesto actual." };
        const proposal: BudgetProposal = {
          owner: i.balance,
          ownerLabel: OWNER_LABEL[i.balance],
          summary: i.resumen,
          items,
        };
        onProposal(proposal);
        return {
          mostrada: true,
          aviso: "Propuesta mostrada con el botón Aplicar. NO está guardada hasta que la persona lo pulse.",
          propuesta: proposal,
        };
      },
    },
    {
      name: "crear_archivo",
      description:
        "Crea un archivo para que la persona lo descargue: Excel (xlsx, con «hojas» de filas), Word (docx) o PDF (pdf), estos dos con «bloques» (títulos, párrafos, listas y tablas). Úsala solo cuando la persona pida un archivo, Excel, Word, PDF, informe o documento para descargar. Las cifras tienen que salir antes de las otras herramientas. En Excel pon los importes como números (sin «€» ni puntos de miles) para que se puedan sumar. En tablas de Word y PDF puedes poner los importes como número o como texto («1.234,56 €»); para destacar una fila (subtotales, total) escribe sus celdas como **texto**. La persona verá un botón para descargarlo.",
      schema: FileSpec,
      run: async (input: FileSpec) => {
        const f = await buildFile(input);
        return {
          creado: true,
          archivo: f.name,
          formato: f.format,
          aviso: "La persona ya ve el botón para descargarlo en el chat. No pongas enlaces ni digas que lo has enviado por otro medio.",
        };
      },
    },
  ];

  const api: Anthropic.Beta.BetaTool[] = defs.map((d) => {
    const { $schema: _ignored, ...schema } = z.toJSONSchema(d.schema) as Record<string, unknown>;
    void _ignored;
    return {
      name: d.name,
      description: d.description,
      input_schema: schema as Anthropic.Beta.BetaTool["input_schema"],
      eager_input_streaming: true,
    };
  });

  async function run(name: string, input: unknown): Promise<{ content: string; isError: boolean }> {
    const def = defs.find((d) => d.name === name);
    if (!def) return { content: `Herramienta desconocida: ${name}`, isError: true };
    const parsed = def.schema.safeParse(input);
    if (!parsed.success) {
      return { content: `Datos no válidos: ${parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")}`, isError: true };
    }
    try {
      const out = await def.run(parsed.data as never);
      return { content: JSON.stringify(out), isError: false };
    } catch (e) {
      return { content: e instanceof Error ? e.message : "Error al consultar los datos.", isError: true };
    }
  }

  return { api, run };
}

/** Texto corto de lo que se está consultando (se ve en el chat). */
export const TOOL_STATUS: Record<string, string> = {
  hoja_balance: "Leyendo la hoja de Balances…",
  resumen_mes: "Mirando el resumen del mes…",
  presupuesto_mes: "Mirando el presupuesto…",
  buscar_movimientos: "Buscando movimientos…",
  supermercado_mes: "Mirando Supermercado…",
  proponer_presupuesto: "Preparando la propuesta…",
  crear_archivo: "Creando el archivo…",
};

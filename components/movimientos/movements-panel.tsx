import Link from "next/link";
import { BankSyncButton } from "@/components/movimientos/bank-sync-button";
import { ConceptChangeProvider } from "@/components/movimientos/concept-change";
import { ConceptsProvider } from "@/components/movimientos/concepts-context";
import { MovementFilters } from "@/components/movimientos/filters";
import { MovementsList } from "@/components/movimientos/movements-list";
import { Pagination } from "@/components/movimientos/pagination";
import { MonthSelect } from "@/components/resumen/month-select";
import { balancePath } from "@/lib/balance";
import { bankConfigured } from "@/lib/banking/enable-banking";
import {
  getQuickAddData,
  listAccounts,
  listBalanceAccounts,
  listConcepts,
  listPayments,
  listTransactions,
  type DataContext,
  type TxType,
} from "@/lib/data";
import { formatAmount } from "@/lib/format";
import { MANUAL_ACCOUNT } from "@/lib/labels";
import { ALL_MONTHS, type YearMonth } from "@/lib/months";
import { matchesWords, searchWords } from "@/lib/search";

/** Movimientos por página (abajo, números de página para navegar). */
const PAGE_SIZE = 50;

export type MovementsQuery = { q?: string; cuenta?: string; concepto?: string; tipo?: string; pagina?: string };

/**
 * Tabla «Movimientos» de un Balance: los de sus bancos y los gastos apuntados
 * a mano (sin Amex, que tiene su módulo), juntos y por fecha. Aquí se pone el concepto.
 */
export async function MovementsPanel({
  ctx,
  ym,
  minYm,
  maxYm,
  mes,
  query,
  today,
  params,
}: {
  ctx: DataContext;
  /** null = todos los meses. */
  ym: YearMonth | null;
  minYm: YearMonth;
  maxYm: YearMonth;
  /** Valor de «?mes=» tal como está en la URL. */
  mes: string | undefined;
  query: MovementsQuery;
  today: string;
  /** Parámetros que se conservan en los enlaces (ver, vista…). */
  params: Record<string, string>;
}) {
  const path = balancePath(ctx.owner);
  const [accounts, concepts, form, bankAccounts] = await Promise.all([
    listAccounts(ctx, ctx.owner),
    listConcepts(ctx, ctx.owner),
    getQuickAddData(ctx),
    bankConfigured() ? listBalanceAccounts(ctx) : Promise.resolve([]),
  ]);

  // Filtros validados contra lo que hay en el Balance.
  const cuenta = query.cuenta === MANUAL_ACCOUNT || accounts.some((a) => a.id === query.cuenta) ? query.cuenta : undefined;
  const concepto = query.concepto === "sin" || concepts.some((c) => c.id === query.concepto) ? query.concepto : undefined;
  const tipo = (["ingreso", "gasto", "no-cuenta"] as const).find((t): t is TxType & typeof t => t === query.tipo);
  const q = query.q?.slice(0, 100);

  const onlyPayments = cuenta === MANUAL_ACCOUNT;
  // Los apuntados a mano son siempre gastos que cuentan, sin cuenta del banco.
  const withPayments = (!cuenta || onlyPayments) && tipo !== "ingreso" && tipo !== "no-cuenta";
  const [rows, allPayments] = await Promise.all([
    onlyPayments ? Promise.resolve([]) : listTransactions(ctx, { ym, accountId: cuenta, concept: concepto, type: tipo, q }),
    withPayments ? listPayments(ctx, ym) : Promise.resolve([]),
  ]);
  const words = searchWords(q);
  const payments = allPayments.filter(
    ({ payment: p }) =>
      (!concepto || (concepto === "sin" ? p.conceptId === null : p.conceptId === concepto)) && matchesWords(words, p.description, p.comment),
  );

  const counted = rows.filter((r) => r.flow === "normal");
  const incoming = counted.reduce((s, r) => s + Math.max(r.amount, 0), 0);
  const outgoing = counted.reduce((s, r) => s + Math.max(-r.amount, 0), 0) + payments.reduce((s, m) => s + m.payment.amount, 0);
  const missing = counted.filter((r) => !r.conceptId).length + payments.filter((m) => !m.payment.conceptId).length;
  const total = rows.length + payments.length;

  // Páginas: mismo orden que la lista (más reciente primero; en el mismo día,
  // primero los del banco). Los totales cuentan todas las páginas.
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageParam = Number(query.pagina);
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? Math.min(pageParam, pages) : 1;
  const slice = [
    ...rows.map((tx) => ({ date: tx.date, tx, row: null })),
    ...payments.map((row) => ({ date: row.payment.date, tx: null, row })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const keep: Record<string, string> = { ...params };
  for (const [k, v] of Object.entries({ cuenta, concepto, tipo, q })) if (v) keep[k] = v;
  const withMonth = mes ? { ...keep, mes } : keep;
  const canSync = bankAccounts.some((a) => a.linked);

  return (
    <ConceptsProvider tab={ctx.owner} initial={concepts}>
      <ConceptChangeProvider>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <MonthSelect ym={ym} minYm={minYm} maxYm={maxYm} pathname={path} params={keep} className="min-w-0 flex-1 sm:max-w-72" allOption />
          {canSync && <BankSyncButton owner={ctx.owner} />}
        </div>
        <MovementFilters accounts={accounts} concepts={concepts} />
        <p className="mt-3 mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums" aria-live="polite">
          <span>
            <strong className="text-foreground">{total.toLocaleString("es-ES")}</strong> {total === 1 ? "movimiento" : "movimientos"}
          </span>
          <span>
            Entra <strong className="text-foreground">{formatAmount(incoming)}</strong>
          </span>
          <span>
            Sale <strong className="text-foreground">{formatAmount(outgoing)}</strong>
          </span>
          {missing > 0 && concepto !== "sin" && (
            <Link
              href={`${path}?${new URLSearchParams({ ...withMonth, ...(ym ? {} : { mes: ALL_MONTHS }), concepto: "sin" })}`}
              scroll={false}
              className="font-semibold text-warning hover:underline"
            >
              {missing} sin concepto →
            </Link>
          )}
        </p>
        <MovementsList
          rows={slice.flatMap((it) => (it.tx ? [it.tx] : []))}
          accounts={accounts}
          manual={slice.flatMap((it) => (it.row ? [it.row] : []))}
          form={{ ...form, today }}
        />
        <Pagination page={page} pages={pages} pathname={path} params={withMonth} />
      </ConceptChangeProvider>
    </ConceptsProvider>
  );
}

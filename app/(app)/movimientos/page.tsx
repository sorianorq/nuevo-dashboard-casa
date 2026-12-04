import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Landmark, LayoutList, Scale, Wallet } from "lucide-react";
import { BalanceSwitcher } from "@/components/layout/balance-switcher";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { SegmentedLinks } from "@/components/layout/segmented";
import { AccountBalances, CasaControl } from "@/components/movimientos/account-balances";
import { BankSyncButton } from "@/components/movimientos/bank-sync-button";
import { ConceptChangeProvider } from "@/components/movimientos/concept-change";
import { ConceptsProvider } from "@/components/movimientos/concepts-context";
import { MovementFilters } from "@/components/movimientos/filters";
import { MovementsList } from "@/components/movimientos/movements-list";
import { Pagination } from "@/components/movimientos/pagination";
import { AmexView } from "@/components/pagos/amex-view";
import { AmexMerchants } from "@/components/pagos/amex-merchants";
import { MonthSelect } from "@/components/resumen/month-select";
import { SectionIcon, StatCard, StatGroup } from "@/components/resumen/stat-card";
import { buttonVariants } from "@/components/ui/button";
import {
  countWithoutConcept,
  getAmex,
  getAmexLive,
  getDataContext,
  getQuickAddData,
  listAccounts,
  listBalanceAccounts,
  casaMainAccount,
  casaMainBalance,
  listAmexRows,
  listAmexMerchants,
  getAmexControl,
  getTransferProposals,
  listBankBalances,
  listBankConnections,
  listConcepts,
  listManualPayments,
  listTransactions,
  type DataContext,
  type TxType,
} from "@/lib/data";
import { linkAmex } from "@/lib/amex/link";
import { OWNER_LABEL } from "@/lib/balance";
import { bankConfigured } from "@/lib/banking/enable-banking";
import { MANUAL_ACCOUNT } from "@/lib/labels";
import { formatMonth, formatMonthTitle } from "@/lib/format";
import { ALL_MONTHS, compareYm, parseYm, todayIso, ymKey, ymOf, type YearMonth } from "@/lib/months";
import { matchesWords, searchWords } from "@/lib/search";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "@/components/resumen/animated-number";

export const metadata: Metadata = { title: "Movimientos" };

const PATH = "/movimientos";

type SP = Awaited<PageProps<"/movimientos">["searchParams"]>;

/**
 * Movimientos: pestañas Casa · <persona> · Amex, «Traer del banco» y
 * enlaces a Bancos y Cuentas.
 * Casa: los movimientos de la cuenta principal (Sabadell Gasto) y los gastos
 * de la American Express, que se cargan en ella. La persona: sus movimientos
 * del banco y sus gastos apuntados a mano. Amex: la lista de la American Express.
 */
export default function MovimientosPage(props: PageProps<"/movimientos">) {
  return (
    <>
      <PageHeader
        title="Movimientos"
        actions={
          <>
            <Suspense fallback={null}>
              <BankSyncSlot />
            </Suspense>
            <Link
              href="/movimientos/bancos"
              aria-label="Bancos conectados"
              className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-xl px-3 sm:px-4")}
            >
              <Landmark aria-hidden />
              <span className="hidden sm:inline">Bancos</span>
            </Link>
            <Link
              href="/movimientos/cuentas"
              aria-label="Cuentas"
              className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-xl px-3 sm:px-4")}
            >
              <Wallet aria-hidden />
              <span className="hidden sm:inline">Cuentas</span>
            </Link>
          </>
        }
      />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

/** «Traer del banco», solo si este usuario tiene alguna cuenta conectada y con permiso vigente. */
async function BankSyncSlot() {
  if (!bankConfigured()) return null;
  let active = false;
  try {
    const ctx = await getDataContext();
    const { sessions, links } = await listBankConnections(ctx);
    active = links.some((l) => sessions.some((s) => s.id === l.sessionId && !s.expired));
  } catch (e) {
    console.error(e);
  }
  return active ? <BankSyncButton /> : null;
}

/** Saldo del banco con la IP y el navegador de quien mira (sin el límite de consultas al día). */
async function liveBankBalances(ctx: DataContext) {
  try {
    const h = await headers();
    return await listBankBalances(ctx, { ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null, userAgent: h.get("user-agent") });
  } catch (e) {
    console.error(e);
    return [];
  }
}

/** Saldo real de la cuenta principal de Casa (con la conexión de quien la conectó). */
async function liveMainBalance(ctx: DataContext, accountId: string) {
  try {
    const h = await headers();
    return await casaMainBalance(ctx, accountId, { ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null, userAgent: h.get("user-agent") });
  } catch (e) {
    console.error(e);
    return { id: accountId, ok: false as const, error: "No se ha podido leer el saldo." };
  }
}

/** Desplegable de mes: desde enero de hace dos años (como Resumen). */
const minYmOf = (currentYm: YearMonth): YearMonth => ({ year: currentYm.year - 2, month: 1 });

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function Content({ searchParams }: { searchParams: PageProps<"/movimientos">["searchParams"] }) {
  const sp = await searchParams;
  const ctx = await getDataContext(sp);
  const today = todayIso();
  const currentYm = ymOf(today);
  const requested = parseYm(str(sp.mes));
  const ym = requested && compareYm(requested, currentYm) <= 0 ? requested : currentYm;
  const amex = str(sp.ver) === "amex";
  // «Todos los meses»: solo en Casa y la persona (Amex va por mes).
  const allMonths = str(sp.mes) === ALL_MONTHS;

  // Pestañas: el mes elegido se conserva al cambiar.
  const mes = allMonths ? ALL_MONTHS : requested && compareYm(ym, currentYm) !== 0 ? ymKey(ym) : undefined;
  const href = (params: Record<string, string>) => {
    const q = new URLSearchParams(params);
    if (mes) q.set("mes", mes);
    const s = q.toString();
    return s ? `${PATH}?${s}` : PATH;
  };
  const tabs = (
    <SegmentedLinks
      label="Ver movimientos de"
      className="mx-auto w-full max-w-md lg:mx-0"
      items={[
        { label: OWNER_LABEL.casa, href: href({}), active: !amex && ctx.tab === "casa" },
        { label: OWNER_LABEL[ctx.person], href: href({ balance: "personal" }), active: !amex && ctx.tab === "personal" },
        { label: "Amex", href: href({ ver: "amex" }), active: amex },
      ]}
    />
  );

  return (
    <>
      {ctx.role === "admin" && <BalanceSwitcher role={ctx.role} person={ctx.person} tab={ctx.tab} showTabs={false} className="mb-3 lg:mb-3" />}
      {amex ? (
        <AmexTab ctx={ctx} ym={ym} currentYm={currentYm} today={today} tabs={tabs} />
      ) : (
        <BalanceTab ctx={ctx} sp={sp} ym={allMonths ? null : ym} currentYm={currentYm} today={today} tabs={tabs} />
      )}
    </>
  );
}

type TabProps = { ctx: DataContext; ym: YearMonth; currentYm: YearMonth; today: string; tabs: React.ReactNode };

async function AmexTab({ ctx, ym, currentYm, today, tabs }: TabProps) {
  const [{ concepts, conceptsComplete, history, ...data }, live, merchants, casaConcepts] = await Promise.all([
    getAmex(ym),
    getAmexLive(ym),
    listAmexMerchants(ctx),
    listConcepts(ctx, "casa"),
  ]);
  // Lista en directo desde Sumanza, enlazada con los gastos guardados; sin Sumanza, lo guardado.
  const rows = live.ok ? linkAmex(live.movements, data.month, live.edge) : data.month.map((payment) => ({ kind: "app" as const, payment }));
  return (
    <>
      {/* Pestañas y mes en la misma fila, como en Casa y en Resumen. */}
      <div className="mb-5 flex flex-col gap-3 lg:mb-6 lg:flex-row lg:items-center lg:justify-between">
        {tabs}
        <MonthSelect
          ym={ym}
          minYm={minYmOf(currentYm)}
          maxYm={currentYm}
          pathname={PATH}
          params={{ ver: "amex" }}
          className="w-full lg:w-auto"
        />
      </div>
      <AmexView
        data={data}
        rows={rows}
        live={live.ok ? { ok: true, updatedAt: live.updatedAt } : { ok: false, error: live.error }}
        monthLabel={formatMonth(ym.year, ym.month)}
        monthNav={null}
        concepts={concepts}
        conceptsComplete={conceptsComplete}
        history={history}
        me={ctx.person}
        visibleOwners={ctx.allowedOwners}
        today={today}
      />
      <AmexMerchants merchants={merchants.merchants} expenses={merchants.expenses} concepts={casaConcepts} />
    </>
  );
}

/** Movimientos por página (abajo, números de página para navegar). */
const PAGE_SIZE = 50;

async function BalanceTab({ ctx, sp, ym, currentYm, today, tabs }: Omit<TabProps, "ym"> & { sp: SP; ym: YearMonth | null }) {
  // Casa: solo la cuenta principal (Sabadell Gasto) y los gastos de la Amex,
  // que se cargan en ella (decisión de Ricardo, 03/12/2026).
  const main = ctx.owner === "casa" ? await casaMainAccount(ctx) : null;
  // Saldo en cuenta (persona): solo el real, del banco; con un mes pasado no se enseña.
  const showBalances = !main && (!ym || compareYm(ym, currentYm) >= 0);
  const [allAccounts, concepts, missing, form, balanceAccounts] = await Promise.all([
    listAccounts(ctx, ctx.owner),
    listConcepts(ctx, ctx.owner),
    countWithoutConcept(ctx),
    getQuickAddData(ctx),
    showBalances ? listBalanceAccounts(ctx) : Promise.resolve([]),
  ]);
  const accounts = main ? allAccounts.filter((a) => a.id === main.id) : allAccounts;
  // Saldo del banco: llega después, sin frenar la página.
  const bankBalances = showBalances && balanceAccounts.some((a) => a.linked) ? liveBankBalances(ctx) : Promise.resolve([]);
  const mainBalance = main ? liveMainBalance(ctx, main.id) : null;
  const [amexControl, proposals] = main
    ? await Promise.all([getAmexControl(ctx, today, main.id), getTransferProposals(ctx, today)])
    : [null, []];

  // Filtros validados contra lo que el Balance puede ver.
  const cuentaParam = str(sp.cuenta);
  const cuenta = cuentaParam === MANUAL_ACCOUNT || accounts.some((a) => a.id === cuentaParam) ? cuentaParam : undefined;
  const conceptParam = str(sp.concepto);
  const concepto = conceptParam === "sin" || concepts.some((c) => c.id === conceptParam) ? conceptParam : undefined;
  const tipoParam = str(sp.tipo);
  const tipo = (["ingreso", "gasto", "no-cuenta"] as const).includes(tipoParam as TxType) ? (tipoParam as TxType) : undefined;
  const q = str(sp.q)?.slice(0, 100);

  const onlyManual = cuenta === MANUAL_ACCOUNT;
  // Los gastos a mano son siempre gastos que cuentan, sin cuenta del banco.
  const withManual = (!cuenta || onlyManual) && tipo !== "ingreso" && tipo !== "no-cuenta";
  const [rows, allManual] = await Promise.all([
    onlyManual ? Promise.resolve([]) : listTransactions(ctx, { ym, accountId: main ? main.id : cuenta, concept: concepto, type: tipo, q }),
    !withManual ? Promise.resolve([]) : main ? listAmexRows(ctx, ym) : listManualPayments(ctx, ym, ctx.owner),
  ]);
  const words = searchWords(q);
  const manual = allManual.filter(
    ({ payment: p }) =>
      (!concepto || (concepto === "sin" ? p.conceptId === null : p.conceptId === concepto)) &&
      matchesWords(words, p.description, p.comment),
  );

  const counted = rows.filter((r) => r.flow === "normal");
  const income = counted.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0);
  const expenses =
    counted.filter((r) => r.amount < 0).reduce((s, r) => s - r.amount, 0) + manual.reduce((s, m) => s + m.payment.amount, 0);

  const keep: Record<string, string> = {};
  for (const [k, v] of Object.entries({ balance: str(sp.balance), cuenta, concepto, tipo, q })) if (v) keep[k] = v;
  const balanceQs = ctx.tab === "personal" ? "?balance=personal" : "";
  const filtered = Boolean(cuenta || concepto || tipo || q);
  const periodLabel = ym ? formatMonthTitle(ym.year, ym.month) : "Todos los meses";
  const periodNote = filtered ? `${periodLabel} · con filtros` : periodLabel;
  const total = rows.length + manual.length;

  // Páginas: mismo orden que la lista (más reciente primero; en el mismo día,
  // primero los del banco). Los totales cuentan todas las páginas.
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageParam = Number(str(sp.pagina));
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? Math.min(pageParam, pages) : 1;
  const ordered = [
    ...rows.map((tx) => ({ date: tx.date, tx, row: null })),
    ...manual.map((row) => ({ date: row.payment.date, tx: null, row })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const slice = ordered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const shownRows = slice.flatMap((it) => (it.tx ? [it.tx] : []));
  const shownManual = slice.flatMap((it) => (it.row ? [it.row] : []));
  const pageParams = { ...keep, ...(str(sp.mes) ? { mes: str(sp.mes) as string } : {}) };

  return (
    <ConceptsProvider tab={ctx.tab} initial={concepts}>
      <ConceptChangeProvider>
        <div className="mb-5 flex flex-col gap-3 lg:mb-6 lg:flex-row lg:items-center lg:justify-between">
          {tabs}
          <MonthSelect
            ym={ym}
            minYm={minYmOf(currentYm)}
            maxYm={currentYm}
            pathname={PATH}
            params={keep}
            className="w-full lg:w-auto"
            allOption
          />
        </div>

        {/* Cifras del periodo, como las tarjetas de Resumen. */}
        <StatGroup className="mb-4 lg:mb-6">
          <StatCard
            icon={ArrowDownToLine}
            tone="var(--series-income)"
            label="Ingresos"
            value={<AnimatedNumber value={income} kind="amount" />}
            note={periodNote}
          />
          <StatCard
            icon={ArrowUpFromLine}
            tone="var(--series-expense)"
            label="Gastos"
            value={<AnimatedNumber value={expenses} kind="amount" />}
            note={periodNote}
          />
          <StatCard
            icon={Scale}
            tone="var(--series-savings)"
            label="Saldo"
            value={<AnimatedNumber value={income - expenses} kind="amount" />}
            valueClassName={income - expenses < 0 ? "text-warning" : undefined}
            note={periodNote}
          />
          <StatCard
            icon={missing > 0 ? AlertTriangle : CheckCircle2}
            tone={missing > 0 ? "var(--warning)" : "var(--positive)"}
            label="Sin concepto"
            value={<AnimatedNumber value={missing} kind="integer" />}
            note={
              missing > 0 ? (
                <Link href={`/movimientos/revisar${balanceQs}`} className="font-semibold text-brand hover:underline">
                  Revisar →
                </Link>
              ) : (
                "Todo con concepto"
              )
            }
          />
        </StatGroup>

        {main && mainBalance && amexControl && (
          <CasaControl account={main} balance={mainBalance} control={amexControl} proposals={proposals} today={today} />
        )}
        {showBalances && <AccountBalances accounts={balanceAccounts} bank={bankBalances} />}

        <section className="fc-float mb-4 p-4 lg:mb-6 lg:p-5" aria-labelledby="mov-title">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="mov-title" className="flex items-center gap-2 text-sm font-bold">
              <SectionIcon icon={LayoutList} tone="var(--series-expense)" />
              Movimientos
              <span className="ml-1 text-xs font-medium text-muted-foreground">{periodLabel}</span>
            </h2>
            <p className="text-xs text-muted-foreground" aria-live="polite">
              <span className="font-bold text-foreground tabular-nums">{total.toLocaleString("es-ES")}</span> movimientos
              {manual.length > 0 && ` (${manual.length} ${main ? "de la Amex" : "a mano"})`}
            </p>
          </div>
          <MovementFilters accounts={accounts} concepts={concepts} manualLabel={main ? "Gastos de la Amex" : undefined} />
        </section>

        <MovementsList rows={shownRows} accounts={accounts} manual={shownManual} form={{ ...form, today }} />

        <Pagination page={page} pages={pages} pathname={PATH} params={pageParams} />
        {pages > 1 && (
          <p className="mt-2 text-center text-xs text-muted-foreground tabular-nums">
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} de {total}
          </p>
        )}
      </ConceptChangeProvider>
    </ConceptsProvider>
  );
}

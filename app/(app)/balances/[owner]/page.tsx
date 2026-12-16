import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Landmark, LayoutList, TriangleAlert, Wallet, Waypoints, type LucideIcon } from "lucide-react";
import { BudgetRings } from "@/components/balances/budget-rings";
import { MonthBars } from "@/components/balances/month-bars";
import { ConceptTiles } from "@/components/balances/concept-tiles";
import { BalanceCards, type BudgetLeft } from "@/components/balances/balance-cards";
import { AddConceptButton, BalanceEditor, ManualModeButton } from "@/components/balances/balance-editor";
import { BalanceMonthList } from "@/components/balances/balance-month-list";
import { BalanceTable } from "@/components/balances/balance-table";
import { BalanceOverlay } from "@/components/balances/overlay";
import { VIEW_LABEL, parseView, type BalanceView } from "@/components/balances/shared";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { SegmentedLinks } from "@/components/layout/segmented";
import { MovementsPanel } from "@/components/movimientos/movements-panel";
import { BudgetView } from "@/components/presupuesto/budget-view";
import { MonthSelect } from "@/components/resumen/month-select";
import { Skeleton } from "@/components/ui/skeleton";
import { balancePath, isOwner, OWNER_LABEL } from "@/lib/balance";
import type { BalanceRow, BalanceSheet } from "@/lib/calc/balance";
import { getAmexOwed, getBalance, getBudget, getDataContext, listBalanceAccounts, listBankBalances, type DataContext } from "@/lib/data";
import { formatAmount, formatMonth, formatMonthTitle } from "@/lib/format";
import { ALL_MONTHS, compareYm, parseYm, todayIso, ymKey, ymOf, type YearMonth } from "@/lib/months";
import { cn } from "@/lib/utils";

type Props = PageProps<"/balances/[owner]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { owner } = await params;
  return { title: isOwner(owner) ? OWNER_LABEL[owner] : "Balances" };
}

/**
 * Pantalla de un Balance (Casa, Ricardo o Andrea): cuatro cifras del mes y la
 * hoja anual. Movimientos y Presupuesto se abren como tablas superpuestas
 * (?ver=movimientos | presupuesto); Flujo de dinero y Bancos tienen su
 * pantalla, también del Balance.
 */
export default function BalancePage(props: Props) {
  return (
    <>
      <Suspense fallback={<PageSkeleton />}>
        <Content {...props} />
      </Suspense>
      <Suspense fallback={null}>
        <Overlay {...props} />
      </Suspense>
    </>
  );
}

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** Enlace a la pantalla con esos parámetros (los vacíos se quitan). */
function hrefWith(path: string, params: Record<string, string | undefined>) {
  const s = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  return s ? `${path}?${s}` : path;
}

/** Balance, mes y vista pedidos en la URL, ya validados. */
async function readRequest({ params, searchParams }: Props) {
  const [{ owner }, sp] = await Promise.all([params, searchParams]);
  if (!isOwner(owner)) notFound();
  const ctx = await getDataContext(owner);
  const today = todayIso();
  const currentYm = ymOf(today);
  const minYm = { year: currentYm.year - 3, month: 1 };
  const requested = parseYm(str(sp.mes));
  // Sin meses futuros.
  const ym = requested && compareYm(requested, currentYm) <= 0 ? requested : currentYm;
  const mes = compareYm(ym, currentYm) === 0 ? undefined : ymKey(ym);
  const view = parseView(str(sp.vista));
  const all = str(sp.todos) === "1";
  /** Lo que se conserva en los enlaces de la pantalla (sin el mes). */
  const base = { vista: view === "real" ? undefined : view, todos: all ? "1" : undefined };
  return { sp, ctx, today, currentYm, minYm, ym, mes, view, all, base, path: balancePath(owner) };
}

/** Saldo del banco con la IP y el navegador de quien mira (sin el límite de consultas al día). */
async function liveBalances(ctx: DataContext) {
  try {
    const h = await headers();
    return await listBankBalances(ctx, { ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null, userAgent: h.get("user-agent") });
  } catch (e) {
    console.error(e);
    return [];
  }
}

/** Lo que queda del presupuesto de Gastos del mes, con las mismas cuentas que la tabla Presupuesto. */
function budgetLeft(sheet: BalanceSheet, m: number): BudgetLeft | null {
  const flat = (rows: BalanceRow[]): BalanceRow[] => rows.flatMap((r) => (r.kind === "subtotal" ? flat(r.children) : [r]));
  const rows = flat(sheet.blocks.find((b) => b.section === "gastos")?.rows ?? []);
  const inside = rows.filter((r) => r.budget[m] !== null);
  if (!inside.length) return null;
  const sum = (list: BalanceRow[], key: "real" | "budget") => list.reduce((s, r) => s + (r[key][m] ?? 0), 0);
  return { budget: sum(inside, "budget"), spent: sum(inside, "real"), outside: sum(rows.filter((r) => r.budget[m] === null), "real") };
}

const only = (params: Record<string, string | undefined>) =>
  Object.fromEntries(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));

async function Content(props: Props) {
  const { ctx, currentYm, minYm, ym, mes, view, all, base, path } = await readRequest(props);
  const monthsElapsed = ym.year < currentYm.year ? 12 : currentYm.month;
  const [data, accounts] = await Promise.all([
    getBalance(ctx, ym.year, monthsElapsed, { includeArchived: all }),
    listBalanceAccounts(ctx).catch((e) => {
      console.error(e);
      return [];
    }),
  ]);
  const linked = accounts.filter((a) => a.linked).map((a) => a.name);
  const m = ym.month - 1;
  const totalOf = (section: string) => data.blocks.find((b) => b.section === section)?.total.real[m] ?? null;
  const groups = data.blocks.flatMap((b) =>
    b.rows.filter((r) => r.kind === "subtotal" && !r.archived).map((r) => ({ id: r.id, name: r.name, section: b.section })),
  );
  const hiddenCount = data.hidden.length;
  const empty = data.blocks.every((b) => b.rows.length === 0);

  return (
    <BalanceEditor tab={ctx.owner} year={ym.year} monthsElapsed={monthsElapsed} groups={groups} hidden={data.hidden} comments={data.comments}>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:mb-6">
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight lg:text-[32px]">{OWNER_LABEL[ctx.owner]}</h1>
          <nav aria-label={`Tablas y pantallas de ${OWNER_LABEL[ctx.owner]}`} className="grid grid-cols-4 gap-2 sm:flex sm:gap-3">
            <ActionLink href={hrefWith(path, { ...base, mes, ver: "movimientos" })} icon={LayoutList} label="Movimientos" tile="bg-act-mov" scroll={false} />
            <ActionLink href={hrefWith(path, { ...base, mes, ver: "presupuesto" })} icon={Wallet} label="Presupuesto" tile="bg-act-pre" scroll={false} />
            <ActionLink href={`${path}/flujo`} icon={Waypoints} label="Flujo" tile="bg-act-flu" />
            <ActionLink href={`${path}/bancos`} icon={Landmark} label="Bancos" tile="bg-act-ban" />
          </nav>
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <MonthSelect ym={ym} minYm={minYm} maxYm={currentYm} pathname={path} params={only(base)} className="w-full lg:w-72" />
        <SegmentedLinks
          label="Vista de la hoja"
          className="w-full lg:w-auto lg:min-w-80"
          items={(Object.keys(VIEW_LABEL) as BalanceView[]).map((v) => ({
            label: VIEW_LABEL[v],
            href: hrefWith(path, { ...base, mes, vista: v === "real" ? undefined : v }),
            active: v === view,
          }))}
        />
      </div>

      <BalanceCards
        month={formatMonthTitle(ym.year, ym.month)}
        accounts={linked}
        balances={linked.length ? liveBalances(ctx) : Promise.resolve([])}
        owed={ctx.owner === "casa" ? getAmexOwed() : null}
        income={totalOf("ingresos")}
        spent={totalOf("gastos")}
        left={budgetLeft(data, m)}
      />

      <div className="mb-6 grid grid-cols-1 gap-3 lg:mb-8 lg:grid-cols-2 lg:gap-4 empty:hidden">
        <BudgetRings block={data.blocks.find((b) => b.section === "gastos")} month={m} title="Presupuesto del mes" />
        <MonthBars block={data.blocks.find((b) => b.section === "gastos")} month={m} />
      </div>
      <ConceptTiles block={data.blocks.find((b) => b.section === "gastos")} month={m} title={`Gastos de ${formatMonthTitle(ym.year, ym.month).toLowerCase()}`} />
      <ConceptTiles
        block={data.blocks.find((b) => b.section === "ingresos")}
        month={m}
        title={`Ingresos de ${formatMonthTitle(ym.year, ym.month).toLowerCase()}`}
        income
      />

      {data.orphanManual.length > 0 && (
        <div role="alert" className="mb-4 flex gap-3 rounded-card border border-warning/40 bg-card p-4 text-sm">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div>
            <p className="font-semibold">
              Hay importes escritos a mano en {data.year} cuyo concepto no está en el catálogo; no suman en el Balance:
            </p>
            <ul className="mt-1 text-muted-foreground">
              {data.orphanManual.map((o) => (
                <li key={o.concept}>
                  {o.concept}: <span className="tabular-nums">{formatAmount(o.total)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {empty ? (
        <div className="space-y-4 fc-float px-6 py-10 text-center text-muted-foreground">
          <p>Este Balance aún no tiene conceptos.</p>
          <AddConceptButton variant="primary" />
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">
              <span className="lg:hidden">{formatMonthTitle(ym.year, ym.month)}</span>
              <span className="hidden lg:inline">Año {ym.year}</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={hrefWith(path, { ...base, mes, todos: all ? undefined : "1" })}
                scroll={false}
                className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-muted-foreground hover:bg-accent"
              >
                {all
                  ? "Ocultar filas ocultas y archivadas"
                  : hiddenCount > 0
                    ? `${hiddenCount} ${hiddenCount === 1 ? "fila oculta" : "filas ocultas"} · Mostrar`
                    : "Ver archivados"}
              </Link>
              {view !== "desvio" && <ManualModeButton />}
              <AddConceptButton variant="primary" />
            </div>
          </div>
          <div className="lg:hidden">
            <BalanceMonthList sheet={data} month={ym.month} view={view} showAll={all} />
          </div>
          <div className="hidden lg:block">
            <BalanceTable
              sheet={data}
              year={ym.year}
              view={view}
              currentMonth={ym.year === currentYm.year ? currentYm.month : null}
              showAll={all}
              notes={ctx.owner === "andrea"}
            />
          </div>
        </>
      )}
    </BalanceEditor>
  );
}

/**
 * Botón de la cabecera del Balance como icono de app (Ricardo, 16/12/2026):
 * cuadradito de color con el símbolo en blanco y el nombre debajo, sin caja.
 */
function ActionLink({
  href,
  icon: Icon,
  label,
  tile,
  scroll,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  /** Clase del color del cuadradito (bg-act-…). */
  tile: string;
  scroll?: boolean;
}) {
  return (
    <Link
      href={href}
      scroll={scroll}
      className="group flex min-w-0 flex-col items-center gap-1.5 rounded-xl py-1 text-xs text-foreground sm:w-20"
    >
      <span
        aria-hidden
        className={cn(
          "grid size-11 place-items-center rounded-[12px] text-primary-foreground transition-transform group-hover:scale-105 group-active:scale-95 sm:size-10 sm:rounded-[11px]",
          tile,
        )}
      >
        <Icon className="size-[22px] sm:size-5" strokeWidth={2.2} />
      </span>
      <span className="max-w-full truncate">{label}</span>
    </Link>
  );
}

/** Tabla superpuesta pedida en la URL, si hay alguna. */
async function Overlay(props: Props) {
  const r = await readRequest(props);
  const ver = str(r.sp.ver);
  if (ver !== "movimientos" && ver !== "presupuesto") return null;
  const name = OWNER_LABEL[r.ctx.owner];
  const close = hrefWith(r.path, { ...r.base, mes: r.mes });
  const params = only({ ...r.base, ver });

  if (ver === "presupuesto") {
    return (
      <BalanceOverlay key="presupuesto" title={`Presupuesto de ${name}`} description="Importe al mes por concepto, solo de este Balance." closeHref={close}>
        <Suspense fallback={<PanelSkeleton />}>
          <BudgetPanel {...r} params={params} />
        </Suspense>
      </BalanceOverlay>
    );
  }
  const allMonths = str(r.sp.mes) === ALL_MONTHS;
  return (
    <BalanceOverlay
      key="movimientos"
      title={`Movimientos de ${name}`}
      description="Bancos y gastos apuntados a mano. La Amex tiene su módulo y las compras del súper están en Supermercado."
      closeHref={close}
    >
      <Suspense fallback={<PanelSkeleton />}>
        <MovementsPanel
          ctx={r.ctx}
          ym={allMonths ? null : r.ym}
          minYm={r.minYm}
          maxYm={r.currentYm}
          mes={allMonths ? ALL_MONTHS : r.mes}
          query={{ q: str(r.sp.q), cuenta: str(r.sp.cuenta), concepto: str(r.sp.concepto), tipo: str(r.sp.tipo), pagina: str(r.sp.pagina) }}
          today={r.today}
          params={params}
        />
      </Suspense>
    </BalanceOverlay>
  );
}

async function BudgetPanel({
  ctx,
  ym,
  minYm,
  currentYm,
  today,
  path,
  params,
}: {
  ctx: DataContext;
  ym: YearMonth;
  minYm: YearMonth;
  currentYm: YearMonth;
  today: string;
  path: string;
  params: Record<string, string>;
}) {
  const data = await getBudget(ctx, ym, today);
  return (
    <>
      <MonthSelect ym={ym} minYm={minYm} maxYm={currentYm} pathname={path} params={params} className="mb-4 w-full sm:w-72" />
      <BudgetView tab={ctx.owner} monthLabel={formatMonth(ym.year, ym.month)} data={data} />
    </>
  );
}

function PanelSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Cargando">
      <Skeleton className="h-12 w-full sm:w-72" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

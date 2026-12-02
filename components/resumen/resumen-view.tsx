import type { Summary } from "@/lib/data";
import {
  formatAmount,
  formatMonth,
  formatMonthShort,
  formatMonthTitle,
  formatPercent,
  formatSignedPercent,
} from "@/lib/format";
import { ymKey } from "@/lib/months";
import { yearToDate } from "@/lib/calc/summary";
import { OWNER_LABEL, type Owner } from "@/lib/balance";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarDays,
  ChartColumnBig,
  LayoutList,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { AmexCard } from "./amex-card";
import { ConceptSpend } from "./concept-spend";
import { Delta } from "./delta";
import { IconBubble } from "./stat-card";
import { AnimatedNumber } from "./animated-number";
import { SupermarketCard } from "./supermarket-card";
import { TrendChart } from "./trend-chart";
import { BudgetPace } from "./budget-pace";
import { SavingsHero } from "./savings-hero";

export type ResumenBudget = {
  spent: number;
  budget: number;
  invested: number;
  investBudget: number;
  day: number | null;
  daysInMonth: number;
  href: string;
};

/**
 * Resumen (especificación, apartado 7; diseño minimalista del 02/12/2026).
 * Ahorro del mes en el campo de color · tira de cifras (ingresos, gastos,
 * ahorro del año) · gráfico 12 meses ⅔ + «Este mes» ⅓ (presupuesto,
 * Supermercado, Amex) · gasto por concepto en 2 columnas. Solo presentación.
 */
export function ResumenView({
  summary,
  owner,
  budget,
}: {
  summary: Summary;
  owner: Owner;
  budget: ResumenBudget;
}) {
  const { current, previous, ym } = summary;

  const change = (a: number, b: number) => (b > 0 ? a / b - 1 : null);
  const incomeChange = change(current.income, previous.income);
  const expenseChange = change(current.expenses, previous.expenses);
  const totalSpend = summary.byConcept.reduce((s, r) => s + r.amount, 0);
  // Acumulado de enero al mes elegido.
  const ytd = yearToDate(summary.trend, ym);
  const monthName = formatMonth(ym.year, ym.month).split(" ")[0];

  return (
    <div className="space-y-4 lg:space-y-5">
      <SavingsHero
        income={current.income}
        expenses={current.expenses}
        savingsRate={current.savingsRate}
        rateDeltaPoints={summary.savingsRateDeltaPoints}
        monthName={monthName}
      />

      <section
        aria-label="Cifras del mes"
        className="fc-float grid divide-y px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-0 sm:py-2"
      >
        <Kpi
          icon={ArrowDownToLine}
          tone="var(--series-income)"
          label="Ingresos"
          value={<AnimatedNumber value={current.income} kind="amount" />}
          footer={
            <Delta
              value={incomeChange}
              text={
                incomeChange === null ? "" : formatSignedPercent(incomeChange)
              }
              goodWhenUp
              suffix="vs mes ant."
            />
          }
        />
        <Kpi
          icon={ArrowUpFromLine}
          tone="var(--series-expense)"
          label="Gastos"
          value={<AnimatedNumber value={current.expenses} kind="amount" />}
          footer={
            <Delta
              value={expenseChange}
              text={
                expenseChange === null ? "" : formatSignedPercent(expenseChange)
              }
              goodWhenUp={false}
              suffix="vs mes ant."
            />
          }
        />
        <Kpi
          icon={TrendingUp}
          tone="var(--series-savings)"
          label={`Ahorro ${ym.year}`}
          value={<AnimatedNumber value={ytd.savings} kind="amount" />}
          valueClassName={ytd.savings < 0 ? "text-warning" : undefined}
          footer={
            <span className="text-xs text-muted-foreground tabular-nums">
              Enero a {monthName}
              {ytd.savingsRate !== null && (
                <> · tasa {formatPercent(ytd.savingsRate)}</>
              )}
            </span>
          }
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-3 lg:gap-5">
        <section
          className="fc-float min-w-0 p-4 lg:col-span-2 lg:flex lg:flex-col lg:p-6"
          aria-labelledby="trend-title"
        >
          <h2
            id="trend-title"
            className="mb-4 flex items-center gap-3 text-sm font-bold"
          >
            <IconBubble icon={ChartColumnBig} />
            Últimos 12 meses
            <span className="text-xs font-medium text-muted-foreground">
              Balance {OWNER_LABEL[owner]}
            </span>
          </h2>
          <div className="min-h-0 lg:flex-1">
            <TrendChart
              highlight={ymKey(ym)}
              data={summary.trend.map((m) => ({
                key: ymKey(m.ym),
                label: formatMonthShort(m.ym.year, m.ym.month),
                title: formatMonthTitle(m.ym.year, m.ym.month),
                ingresos: m.income,
                gastos: m.expenses,
                ahorro: m.savings,
              }))}
            />
          </div>
        </section>
        <section
          className="fc-float min-w-0 p-4 lg:p-6"
          aria-labelledby="month-title"
        >
          <h2
            id="month-title"
            className="flex items-center gap-3 text-sm font-bold"
          >
            <IconBubble icon={CalendarDays} />
            Este mes
          </h2>
          <div className="mt-4 divide-y">
            <BudgetPace {...budget} />
            <SupermarketCard data={summary.supermarket} />
            <AmexCard
              monthSpent={summary.amex.monthSpent}
              pending={summary.amex.pending}
            />
          </div>
        </section>
      </div>

      <section className="fc-float p-4 lg:p-6" aria-labelledby="concepts-title">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="concepts-title"
            className="flex items-center gap-3 text-sm font-bold"
          >
            <IconBubble icon={LayoutList} />
            Gasto por concepto
            <span className="text-xs font-medium text-muted-foreground">
              {formatMonthTitle(ym.year, ym.month)}
            </span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Total{" "}
            <span className="font-bold text-foreground tabular-nums">
              {formatAmount(totalSpend)}
            </span>
          </p>
        </div>
        <ConceptSpend rows={summary.byConcept} total={totalSpend} />
      </section>
    </div>
  );
}

/** Una cifra de la tira: icono en burbuja, etiqueta, valor y variación. */
function Kpi({
  icon,
  tone,
  label,
  value,
  valueClassName,
  footer,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: React.ReactNode;
  valueClassName?: string;
  footer: React.ReactNode;
}) {
  return (
    <div data-anim-scope className="flex min-w-0 items-center gap-3.5 py-3.5 sm:px-5 sm:py-3 lg:px-6">
      <IconBubble icon={icon} tone={tone} className="size-11 rounded-2xl" />
      <div className="min-w-0">
        <h3 className="text-[13px] font-semibold text-muted-foreground">
          {label}
        </h3>
        <p
          className={`truncate text-[20px] leading-tight font-extrabold tracking-tight tabular-nums lg:text-[22px] ${valueClassName ?? ""}`}
        >
          {value}
        </p>
        <div className="mt-0.5">{footer}</div>
      </div>
    </div>
  );
}

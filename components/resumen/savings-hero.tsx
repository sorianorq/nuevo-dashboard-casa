import { PiggyBank } from "lucide-react";
import { formatAmount, formatPercent, formatPoints } from "@/lib/format";
import { AnimatedNumber } from "./animated-number";
import { AnimatedIcon } from "@/components/ui/animated-icon";

/**
 * Cifra principal del Resumen: el ahorro del mes (ingresos − gastos) sobre el
 * campo de color (--hl), con la tasa de ahorro y su variación, y una barra con
 * lo que entró partida en gastado y ahorrado. Si se gastó más de lo que entró,
 * la barra es lo gastado y una marca enseña dónde llegaban los ingresos.
 * Dentro del campo el color no distingue nada: la señal va en ▲/▼ y en el texto.
 */
export function SavingsHero({
  income,
  expenses,
  savingsRate,
  rateDeltaPoints,
  monthName,
}: {
  income: number;
  expenses: number;
  savingsRate: number | null;
  rateDeltaPoints: number | null;
  /** «noviembre» */
  monthName: string;
}) {
  const savings = income - expenses;
  const base = Math.max(income, expenses);
  const over = expenses > income;
  const pct = (v: number) => `${base > 0 ? (v / base) * 100 : 0}%`;

  let line: string;
  if (base <= 0) line = "Aún no hay ingresos ni gastos este mes.";
  else if (income <= 0) line = "Este mes aún no ha entrado nada.";
  else if (over) line = `Se ha gastado ${formatAmount(expenses - income)} más de lo que entró.`;
  else line = `${formatPercent(savingsRate ?? 0)} de lo que entró`;

  return (
    <section
      aria-labelledby="hero-title"
      className="grid gap-5 rounded-[24px] bg-hl p-5 text-on-hl lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-end lg:gap-8 lg:p-7"
    >
      <div className="min-w-0">
        <h2 id="hero-title" className="flex items-center gap-2 text-[13px] font-bold">
          <AnimatedIcon name={PiggyBank.displayName} className="size-[18px]">
            <PiggyBank className="size-[18px]" strokeWidth={2.2} aria-hidden />
          </AnimatedIcon>
          Ahorro de {monthName}
        </h2>
        <p className="mt-2 truncate text-[40px] leading-none font-extrabold tracking-[-0.03em] tabular-nums lg:text-[56px]">
          <AnimatedNumber value={savings} kind="amount" />
        </p>
        <p className="mt-3 text-sm font-semibold">
          {line}
          {rateDeltaPoints !== null && !over && income > 0 && (
            <span className="whitespace-nowrap">
              {" · "}
              <span aria-hidden>{Math.abs(rateDeltaPoints) < 0.05 ? "=" : rateDeltaPoints > 0 ? "▲" : "▼"}</span>{" "}
              {formatPoints(rateDeltaPoints)} vs mes ant.
            </span>
          )}
        </p>
      </div>

      {base > 0 && (
        <div className="min-w-0">
          <div className="flex justify-between gap-3 text-[13px]">
            <span className="font-semibold opacity-80">Ingresos</span>
            <span className="font-bold tabular-nums">{formatAmount(income)}</span>
          </div>
          <div
            className="relative mt-2.5 flex h-3 gap-[3px] rounded-full bg-on-hl/15"
            role="img"
            aria-label={`Ingresos ${formatAmount(income)}; gastos ${formatAmount(expenses)}; ${
              over ? `exceso ${formatAmount(expenses - income)}` : `ahorro ${formatAmount(savings)}`
            }.`}
          >
            {expenses > 0 && (
              <div
                className="fc-grow-x h-full rounded-full bg-on-hl/45"
                style={{ width: over ? "100%" : pct(expenses) }}
                title={`Gastos: ${formatAmount(expenses)}`}
              />
            )}
            {!over && savings > 0 && (
              <div
                className="fc-grow-x h-full flex-1 rounded-full bg-on-hl"
                style={{ "--i": 4 } as React.CSSProperties}
                title={`Ahorro: ${formatAmount(savings)}`}
              />
            )}
            {over && income > 0 && (
              <div className="absolute -top-1.5 -bottom-1.5 w-0.5 rounded-full bg-on-hl" style={{ left: `calc(${pct(income)} - 1px)` }} />
            )}
          </div>
          <dl className="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[13px]">
            <div className="flex gap-1.5">
              <dt className="font-semibold opacity-80">Gastado</dt>
              <dd className="font-bold tabular-nums">
                {formatAmount(expenses)}
                {income > 0 && <span className="ml-1 font-semibold opacity-80">({formatPercent(expenses / income)})</span>}
              </dd>
            </div>
            {!over && (
              <div className="flex gap-1.5">
                <dt className="font-semibold opacity-80">Ahorrado</dt>
                <dd className="font-bold tabular-nums">{income > 0 ? formatPercent(savings / income) : "—"}</dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </section>
  );
}

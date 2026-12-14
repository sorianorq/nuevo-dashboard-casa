import type { BalanceBlock } from "@/lib/calc/balance";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Barras de gastos por mes como las de la app Salud de Apple (Ricardo, 14/12/2026):
 * los últimos seis meses del año hasta el elegido, la media arriba, el presupuesto
 * del mes en línea discontinua y el mes elegido resaltado con su importe.
 */
const SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const whole = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0, useGrouping: "always" });

export function MonthBars({ block, month }: { block: BalanceBlock | undefined; month: number }) {
  if (!block) return null;
  const first = Math.max(0, month - 5);
  const months = Array.from({ length: month - first + 1 }, (_, i) => first + i);
  const values = months.map((m) => Math.max(0, block.total.real[m] ?? 0));
  if (values.every((v) => v === 0)) return null;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const budget = block.total.budget[month];
  const hasBudget = budget !== null && budget > 0;

  const max = Math.max(...values, hasBudget ? budget : 0) || 1;
  const pct = (v: number) => (v / max) * 100;
  const range = months.length > 1 ? `${SHORT[first]}–${SHORT[month]}` : SHORT[month];
  const label = `Gastos por mes: ${months.map((m, i) => `${LONG[m]} ${whole.format(values[i])} €`).join(", ")}`;

  return (
    <section aria-labelledby="barras-mes" className="flex flex-col fc-float p-4 lg:p-5">
      <h2 id="barras-mes" className="text-base font-bold lg:text-[17px]">
        Gastos por mes
      </h2>
      <p className="mt-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Media mensual</p>
      <p className="mb-2 text-[26px] leading-tight font-bold tracking-[-0.03em] tabular-nums">
        {whole.format(mean)}
        <span className="text-[15px] font-semibold text-muted-foreground"> € · {range}</span>
      </p>
      <div role="img" aria-label={label} className="mt-auto">
        {/* Zona de barras: 20 px arriba para el importe del mes elegido. */}
        <div className="relative h-36 border-b border-border pt-5 lg:h-40">
          <div className="relative grid h-full grid-cols-6 items-end gap-3">
            {months.map((m, i) => {
              const v = values[i];
              const current = m === month;
              return (
                <div key={m} className="relative flex h-full flex-col items-center justify-end">
                  {current && (
                    <span className="mb-1 shrink-0 text-xs font-semibold tabular-nums" aria-hidden>
                      {whole.format(v)}
                    </span>
                  )}
                  <span
                    aria-hidden
                    className={cn("block w-full max-w-11 shrink-0 rounded-t-lg rounded-b-sm bg-activity-2", !current && "opacity-35")}
                    style={{ height: `${v > 0 ? Math.max(2, pct(v)) : 0}%` }}
                  />
                </div>
              );
            })}
            {hasBudget && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-muted-foreground"
                style={{ bottom: `${pct(budget)}%` }}
              />
            )}
          </div>
        </div>
        <div className="mt-2 grid grid-cols-6 gap-3" aria-hidden>
          {months.map((m) => (
            <span key={m} className={cn("text-center text-xs", m === month ? "font-semibold text-foreground" : "text-muted-foreground")}>
              {SHORT[m]}
            </span>
          ))}
        </div>
      </div>
      {hasBudget && (
        <p className="mt-1 text-[13px] text-muted-foreground tabular-nums">Línea discontinua: presupuesto de {SHORT[month]} ({formatAmount(budget)})</p>
      )}
    </section>
  );
}

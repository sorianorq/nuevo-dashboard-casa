import type { BalanceBlock, BalanceRow } from "@/lib/calc/balance";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Anillos de presupuesto tipo Actividad de Apple (Ricardo, 14/12/2026): los tres
 * grupos o conceptos de gasto con más presupuesto ese mes, con lo gastado frente a
 * lo presupuestado. Si te pasas, el anillo se cierra y la cifra lleva «▲ te pasas».
 */
type Ring = { id: string; name: string; real: number; budget: number };

const RING_STYLE = [
  { stroke: "stroke-activity-1", track: "stroke-activity-1-soft", text: "text-negative" },
  { stroke: "stroke-activity-2", track: "stroke-activity-2-soft", text: "text-warning" },
  { stroke: "stroke-activity-3", track: "stroke-activity-3-soft", text: "text-positive" },
] as const;

function pickRings(block: BalanceBlock, m: number): Ring[] {
  const out: Ring[] = [];
  const budgetOf = (r: BalanceRow) => r.budget[m] ?? 0;
  for (const r of block.rows) {
    if (r.archived) continue;
    if (r.kind === "subtotal") {
      const kids = r.children.filter((c) => !c.archived);
      const budget = kids.reduce((s, c) => s + budgetOf(c), 0);
      if (budget > 0) out.push({ id: r.id, name: r.name, real: r.real[m] ?? 0, budget });
    } else if (budgetOf(r) > 0) {
      out.push({ id: r.id, name: r.name, real: r.real[m] ?? 0, budget: budgetOf(r) });
    }
  }
  return out.sort((a, b) => b.budget - a.budget).slice(0, 3);
}

export function BudgetRings({ block, month, title }: { block: BalanceBlock | undefined; month: number; title: string }) {
  if (!block) return null;
  const rings = pickRings(block, month);
  if (!rings.length) return null;

  const size = 168;
  const width = 18;
  const gap = 3;
  const c = size / 2;
  const label = rings.map((r) => `${r.name} al ${Math.round((r.real / r.budget) * 100)} % de su presupuesto`).join(", ");

  return (
    <section aria-labelledby="anillos" className="mb-6 fc-float p-4 lg:mb-8 lg:p-5">
      <h2 id="anillos" className="mb-3 text-base font-bold lg:text-[17px]">
        {title}
      </h2>
      <div className="flex flex-wrap items-center gap-6">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="shrink-0">
          {rings.map((r, i) => {
            const radius = c - width / 2 - i * (width + gap);
            const len = 2 * Math.PI * radius;
            const share = Math.min(1, Math.max(0, r.real / r.budget));
            const s = RING_STYLE[i];
            return (
              <g key={r.id}>
                <circle cx={c} cy={c} r={radius} fill="none" strokeWidth={width} className={s.track} />
                {share > 0 && (
                  <circle
                    cx={c}
                    cy={c}
                    r={radius}
                    fill="none"
                    strokeWidth={width}
                    strokeLinecap="round"
                    strokeDasharray={`${share * len} ${len}`}
                    transform={`rotate(-90 ${c} ${c})`}
                    className={s.stroke}
                  />
                )}
              </g>
            );
          })}
        </svg>
        <ul className="flex min-w-40 flex-1 flex-col gap-3 lg:grid lg:grid-cols-3 lg:gap-6">
          {rings.map((r, i) => {
            const over = r.real > r.budget + 0.005;
            return (
              <li key={r.id}>
                <p className={cn("text-[15px] font-semibold", RING_STYLE[i].text)}>{r.name}</p>
                <p className="text-[20px] leading-tight font-bold tracking-[-0.02em] tabular-nums">
                  {formatAmount(r.real)}
                  <span className="text-sm font-semibold text-muted-foreground"> de {formatAmount(r.budget)}</span>
                </p>
                <p className={cn("text-[13px] font-semibold tabular-nums", over ? "text-negative" : "text-muted-foreground")}>
                  {over ? `▲ Te pasas en ${formatAmount(r.real - r.budget)}` : `Quedan ${formatAmount(r.budget - r.real)}`}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

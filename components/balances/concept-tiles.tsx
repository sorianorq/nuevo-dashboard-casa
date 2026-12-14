import type { BalanceBlock, BalanceRow } from "@/lib/calc/balance";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Fichas pequeñas con lo de cada concepto (gastos o ingresos) el mes elegido
 * (Ricardo, 14/12/2026), en el orden de la hoja (en Casa empieza por Suministros) y
 * agrupadas como en ella. La tabla sigue debajo.
 */
export function ConceptTiles({
  block,
  month,
  title,
  income = false,
}: {
  block: BalanceBlock | undefined;
  month: number;
  title: string;
  /** Ingresos: pasar del presupuesto no es malo (sin naranja). */
  income?: boolean;
}) {
  if (!block) return null;
  type Group = { id: string; name: string; total: number | null; rows: BalanceRow[] };
  const groups: Group[] = [];
  let loose: Group | null = null;
  // Solo los conceptos con importe ese mes (Ricardo, 14/12/2026: ocultar los que están a 0 €).
  const hasAmount = (r: BalanceRow) => !r.archived && Math.abs(r.real[month] ?? 0) >= 0.005;
  for (const r of block.rows) {
    if (r.archived) continue;
    if (r.kind === "subtotal") {
      loose = null;
      const rows = r.children.filter(hasAmount);
      if (rows.length) groups.push({ id: r.id, name: r.name, total: r.real[month] ?? 0, rows });
    } else {
      if (!hasAmount(r)) continue;
      if (!loose) {
        loose = { id: `suelto-${r.id}`, name: "Otros conceptos", total: null, rows: [] };
        groups.push(loose);
      }
      loose.rows.push(r);
    }
  }
  if (!groups.length) return null;

  return (
    <section aria-label={title} className="mb-6 space-y-4 lg:mb-8">
      <h2 className="text-base font-bold lg:text-[17px]">{title}</h2>
      {groups.map((g) => (
        <div key={g.id} className="space-y-2">
          {/* Si todos van sueltos, sin título «Otros conceptos». */}
          {groups.length > 1 || g.total !== null ? (
            <h3 className="flex items-baseline justify-between gap-3 text-xs font-bold tracking-wide text-muted-foreground uppercase">
              <span>{g.name}</span>
              {g.total !== null && <span className="tabular-nums">{formatAmount(g.total)}</span>}
            </h3>
          ) : null}
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {g.rows.map((r) => (
              <Tile key={r.id} row={r} month={month} income={income} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function Tile({ row, month, income }: { row: BalanceRow; month: number; income: boolean }) {
  const real = row.real[month] ?? 0;
  const budget = row.budget[month];
  const hasBudget = budget !== null && budget > 0;
  const share = hasBudget ? real / budget : 0;
  const over = !income && hasBudget && real > budget + 0.005;
  return (
    <li className="fc-float flex min-h-20 flex-col justify-between gap-1.5 p-3">
      <span className="truncate text-xs font-semibold text-muted-foreground" title={row.name}>
        {row.name}
      </span>
      <span className={cn("text-[17px] leading-none font-extrabold tabular-nums", over && "text-negative")}>
        {formatAmount(real)}
      </span>
      {hasBudget ? (
        <span className="space-y-1">
          <span className="block h-1 overflow-hidden rounded-full bg-track" aria-hidden>
            <span
              className={cn("block h-full rounded-full", over ? "bg-negative" : "bg-brand")}
              style={{ width: `${Math.min(100, Math.max(0, share * 100))}%` }}
            />
          </span>
          <span className="block text-[11px] text-muted-foreground tabular-nums">de {formatAmount(budget)}</span>
        </span>
      ) : (
        <span className="block text-[11px] text-muted-foreground">Sin presupuesto</span>
      )}
    </li>
  );
}

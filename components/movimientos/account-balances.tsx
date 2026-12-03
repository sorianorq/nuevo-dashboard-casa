import { Landmark } from "lucide-react";
import { AnimatedNumber } from "@/components/resumen/animated-number";
import { SectionIcon } from "@/components/resumen/stat-card";
import type { AccountBalance } from "@/lib/data";
import { ACCOUNT_TYPES } from "@/lib/labels";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const typeLabel = (t: string | null) =>
  t && t in ACCOUNT_TYPES
    ? ACCOUNT_TYPES[t as keyof typeof ACCOUNT_TYPES]
    : null;

/**
 * Saldo en cuenta del Balance: el último saldo conocido de cada cuenta (el que
 * traen los extractos o el banco con cada movimiento), con su fecha, y el
 * total. Los préstamos se ven pero no suman. `asOf` = fin del mes elegido si
 * es un mes pasado (saldo a esa fecha); null = el más reciente.
 */
export function AccountBalances({
  balances,
  asOf,
}: {
  balances: AccountBalance[];
  asOf: string | null;
}) {
  if (!balances.length) return null;
  const counted = balances.filter((b) => b.type !== "loan");
  const total = counted.reduce((s, b) => s + b.balance, 0);
  const hasLoans = counted.length < balances.length;

  return (
    <section
      className="fc-float mb-4 p-4 lg:mb-6 lg:p-5"
      aria-labelledby="saldo-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2
          id="saldo-title"
          className="flex items-center gap-2 text-sm font-bold"
        >
          <SectionIcon icon={Landmark} tone="var(--series-savings)" />
          Saldo en cuenta
          <span className="ml-1 text-xs font-medium text-muted-foreground">
            {asOf ? `a ${formatDate(asOf)}` : "último conocido"}
          </span>
        </h2>
        {counted.length > 0 && (
          <div className="text-right">
            <p
              className={cn(
                "text-[22px] leading-tight font-extrabold tracking-tight tabular-nums lg:text-[26px]",
                total < 0 && "text-warning",
              )}
            >
              <AnimatedNumber value={total} kind="amount" />
            </p>
            {hasLoans && (
              <p className="text-xs text-muted-foreground">
                sin contar préstamos
              </p>
            )}
          </div>
        )}
      </div>

      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {balances.map((b) => {
          const sub = [b.bank, typeLabel(b.type)].filter(Boolean).join(" · ");
          return (
            <li
              key={b.id}
              className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-track px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{b.name}</p>
                <p className="truncate text-xs text-muted-foreground tabular-nums">
                  {sub && `${sub} · `}a {formatDate(b.date)}
                </p>
              </div>
              <p
                className={cn(
                  "shrink-0 text-sm font-bold tabular-nums",
                  b.type === "loan"
                    ? "text-muted-foreground"
                    : b.balance < 0 && "text-warning",
                )}
              >
                <AnimatedNumber value={b.balance} kind="amount" />
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

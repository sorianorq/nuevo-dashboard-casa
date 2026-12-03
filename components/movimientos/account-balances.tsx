"use client";

import { useEffect, useState } from "react";
import { Landmark } from "lucide-react";
import { AnimatedNumber } from "@/components/resumen/animated-number";
import { SectionIcon } from "@/components/resumen/stat-card";
import type { AccountBalance } from "@/lib/data";
import { ACCOUNT_TYPES } from "@/lib/labels";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const typeLabel = (t: string | null) => (t && t in ACCOUNT_TYPES ? ACCOUNT_TYPES[t as keyof typeof ACCOUNT_TYPES] : null);

/** El saldo del banco sustituye al de los movimientos de esa cuenta (o la añade). */
function merge(base: AccountBalance[], bank: AccountBalance[]) {
  if (!bank.length) return base;
  const byId = new Map(base.map((b) => [b.id, b]));
  for (const b of bank) byId.set(b.id, b);
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/**
 * Saldo en cuenta del Balance, con su fecha por cuenta y el total. Los
 * préstamos se ven pero no suman.
 * - Primero se pinta el último saldo guardado con los movimientos (extractos y
 *   «Traer del banco»); `bank`, si llega, trae el saldo en directo de las
 *   cuentas conectadas y lo sustituye (las cifras pasan de uno a otro).
 * - `asOf` = fin del mes elegido si es un mes pasado (saldo a esa fecha, sin
 *   banco); null = el más reciente.
 */
export function AccountBalances({
  balances,
  bank,
  asOf,
}: {
  balances: AccountBalance[];
  bank?: Promise<AccountBalance[]>;
  asOf: string | null;
}) {
  const [live, setLive] = useState<AccountBalance[]>([]);
  useEffect(() => {
    let alive = true;
    // La promesa que llega del servidor es un «thenable» de React: su then() no encadena.
    if (bank)
      Promise.resolve(bank)
        .then((v) => alive && setLive(v))
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [bank]);

  const all = merge(balances, live);
  if (!all.length) return null;
  const counted = all.filter((b) => b.type !== "loan");
  const total = counted.reduce((s, b) => s + b.balance, 0);
  const hasLoans = counted.length < all.length;

  return (
    <section className="fc-float mb-4 p-4 lg:mb-6 lg:p-5" aria-labelledby="saldo-title">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="saldo-title" className="flex items-center gap-2 text-sm font-bold">
          <SectionIcon icon={Landmark} tone="var(--series-savings)" />
          Saldo en cuenta
          <span className="ml-1 text-xs font-medium text-muted-foreground">{asOf ? `a ${formatDate(asOf)}` : "último conocido"}</span>
        </h2>
        {counted.length > 0 && (
          <div className="text-right">
            <p className={cn("text-[22px] leading-tight font-extrabold tracking-tight tabular-nums lg:text-[26px]", total < 0 && "text-warning")}>
              <AnimatedNumber value={total} kind="amount" />
            </p>
            {hasLoans && <p className="text-xs text-muted-foreground">sin contar préstamos</p>}
          </div>
        )}
      </div>

      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {all.map((b) => {
          const sub = [b.bank, typeLabel(b.type)].filter(Boolean).join(" · ");
          return (
            <li key={b.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-track px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{b.name}</p>
                <p className="truncate text-xs text-muted-foreground tabular-nums">
                  {sub && `${sub} · `}
                  {b.source === "banco" ? `del banco, ${formatDate(b.date)}` : `a ${formatDate(b.date)}`}
                </p>
              </div>
              <p
                className={cn(
                  "shrink-0 text-sm font-bold tabular-nums",
                  b.type === "loan" ? "text-muted-foreground" : b.balance < 0 && "text-warning",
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

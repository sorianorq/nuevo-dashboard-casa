import { Suspense } from "react";
import { CreditCard, Landmark } from "lucide-react";
import { AnimatedNumber } from "@/components/resumen/animated-number";
import { StatCard } from "@/components/resumen/stat-card";
import type { AmexOwed, LiveBalance } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** «2026-12-02T13:28:38Z» → «02/12 14:28» (hora de Madrid). */
function when(at: string | null) {
  if (!at) return null;
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  const day = formatDate(at).slice(0, 5);
  if (!/T\d{2}:\d{2}/.test(at)) return day;
  return `${day} ${d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })}`;
}

const Pulse = ({ className }: { className?: string }) => (
  <span aria-hidden className={cn("inline-block animate-pulse rounded-md bg-border motion-reduce:animate-none", className)} />
);

/**
 * Movimientos › Casa (decisión de Ricardo, 04/12/2026): dos cifras, nada más.
 * - Saldo de Sabadell Gasto, pedido al banco al abrir la página.
 * - Lo que se debe ahora en la Amex, tal como lo da Amex (vía Sumanza).
 * Las dos llegan después de pintar la página, sin frenarla.
 */
export function CasaCards({ account, balance, owed }: { account: string; balance: Promise<LiveBalance | null>; owed: Promise<AmexOwed> }) {
  return (
    <div className="mb-4 grid grid-cols-1 gap-px sm:grid-cols-2 overflow-hidden rounded-card bg-border lg:mb-6">
      <Suspense fallback={<Waiting icon={Landmark} tone="var(--series-savings)" label={`Saldo en ${account}`} note="Preguntando al banco…" />}>
        <BalanceCard account={account} balance={balance} />
      </Suspense>
      <Suspense fallback={<Waiting icon={CreditCard} tone="var(--series-expense)" label="Adeudado en la Amex" note="Preguntando a Amex…" />}>
        <OwedCard owed={owed} />
      </Suspense>
    </div>
  );
}

function Waiting(props: { icon: typeof Landmark; tone: string; label: string; note: string }) {
  return <StatCard {...props} value={<Pulse className="h-6 w-28" />} />;
}

async function BalanceCard({ account, balance }: { account: string; balance: Promise<LiveBalance | null> }) {
  // null: nadie tiene la cuenta conectada al banco.
  const b = (await balance) ?? { ok: false as const, error: "La cuenta no está conectada al banco." };
  return (
    <StatCard
      icon={Landmark}
      tone="var(--series-savings)"
      label={`Saldo en ${account}`}
      value={b.ok ? <AnimatedNumber value={b.balance} kind="amount" /> : "—"}
      valueClassName={b.ok && b.balance < 0 ? "text-warning" : undefined}
      note={
        b.ok ? (
          `Del banco${when(b.at) ? ` · ${when(b.at)}` : ", ahora"}`
        ) : (
          <span className="line-clamp-2 text-warning" title={b.error}>
            {b.error}
          </span>
        )
      }
    />
  );
}

async function OwedCard({ owed }: { owed: Promise<AmexOwed> }) {
  const o = await owed;
  return (
    <StatCard
      icon={CreditCard}
      tone="var(--series-expense)"
      label="Adeudado en la Amex"
      value={o.ok ? <AnimatedNumber value={o.amount} kind="amount" /> : "—"}
      note={
        o.ok ? (
          `Según Amex${when(o.updatedAt) ? ` · ${when(o.updatedAt)}` : ""}`
        ) : (
          <span className="line-clamp-2 text-warning">{o.error}</span>
        )
      }
    />
  );
}

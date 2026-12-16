import { Suspense } from "react";
import { ArrowDownToLine, ArrowUpFromLine, CreditCard, Landmark, Scale, Wallet } from "lucide-react";
import { AnimatedNumber } from "@/components/resumen/animated-number";
import { StatCard, StatGroup } from "@/components/resumen/stat-card";
import type { AmexOwed, LiveBalance } from "@/lib/data";
import { formatAmount, formatDate } from "@/lib/format";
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

const Pulse = () => <span aria-hidden className="inline-block h-6 w-28 animate-pulse rounded-md bg-border motion-reduce:animate-none" />;

/** Presupuesto de Gastos del mes: solo los conceptos que lo tienen; aparte, lo gastado en los demás. */
export type BudgetLeft = { budget: number; spent: number; outside: number };

/**
 * Las cuatro cifras de un Balance: saldo en el banco, adeudado en la Amex (Casa)
 * o ingresos del mes (persona), gastado y lo que queda del presupuesto. El
 * saldo y la Amex llegan después de pintar la página, sin frenarla.
 */
export function BalanceCards({
  month,
  accounts,
  balances,
  owed,
  income,
  spent,
  left,
}: {
  month: string;
  /** Nombres de las cuentas conectadas al banco. */
  accounts: string[];
  balances: Promise<LiveBalance[]>;
  /** Solo Casa. */
  owed: Promise<AmexOwed> | null;
  income: number | null;
  spent: number | null;
  left: BudgetLeft | null;
}) {
  const bank = {
    icon: Landmark,
    tone: "var(--series-savings)",
    label: accounts.length === 1 ? `Saldo en ${accounts[0]}` : "Saldo en el banco",
  };
  const amex = { icon: CreditCard, tone: "var(--series-expense)", label: "Adeudado en la Amex" };
  const over = left !== null && left.budget - left.spent < 0;
  return (
    <StatGroup className="mb-4 lg:mb-6">
      {accounts.length === 0 ? (
        <StatCard {...bank} value="—" note="Sin cuentas conectadas" />
      ) : (
        <Suspense fallback={<StatCard {...bank} value={<Pulse />} note="Preguntando al banco…" />}>
          <Balance card={bank} balances={balances} />
        </Suspense>
      )}
      {owed ? (
        <Suspense fallback={<StatCard {...amex} value={<Pulse />} note="Preguntando a Amex…" />}>
          <Owed card={amex} owed={owed} />
        </Suspense>
      ) : (
        <StatCard
          icon={ArrowDownToLine}
          tone="var(--series-income)"
          label="Ingresos"
          value={<AnimatedNumber value={income ?? 0} kind="amount" />}
          note={month}
        />
      )}
      <StatCard
        icon={ArrowUpFromLine}
        tone="var(--series-expense)"
        label="Gastado"
        value={<AnimatedNumber value={spent ?? 0} kind="amount" />}
        note={month}
      />
      <StatCard
        icon={Wallet}
        tone={over ? "var(--negative)" : "var(--positive)"}
        label={over ? "Te pasas del presupuesto" : "Queda de presupuesto"}
        value={left ? <AnimatedNumber value={Math.abs(left.budget - left.spent)} kind="amount" /> : "—"}
        valueClassName={over ? "text-negative" : undefined}
        note={
          left ? (
            <>
              de {formatAmount(left.budget)}
              {left.outside > 0 && ` · ${formatAmount(left.outside)} fuera`}
            </>
          ) : (
            "Sin presupuesto"
          )
        }
      />
    </StatGroup>
  );
}

type CardBase = { icon: typeof Landmark; tone: string; label: string };

/**
 * Módulo Amex (Ricardo, 14/12/2026): un solo cuadro con el saldo de hoy de la
 * cuenta de Casa donde se carga la Amex y lo adeudado hoy en la Amex. Las dos
 * cifras llegan después de pintar la página, sin frenarla.
 */
export function AccountAndAmexCards({
  account,
  linked,
  balances,
  owed,
}: {
  account: string;
  /** La cuenta está conectada al banco. */
  linked: boolean;
  balances: Promise<LiveBalance[]>;
  owed: Promise<AmexOwed>;
}) {
  const bank = { icon: Landmark, tone: "var(--series-savings)", label: `Saldo en ${account}` };
  const amex = { icon: CreditCard, tone: "var(--series-expense)", label: "Adeudado en la Amex" };
  const diff = { icon: Scale, tone: "var(--series-income)", label: "Diferencia" };
  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:mb-6 lg:gap-4">
      {linked ? (
        <Suspense fallback={<StatCard {...bank} value={<Pulse />} note="Preguntando al banco…" />}>
          <Balance card={bank} balances={balances} />
        </Suspense>
      ) : (
        <StatCard {...bank} value="—" note="La cuenta no está conectada al banco" />
      )}
      <Suspense fallback={<StatCard {...amex} value={<Pulse />} note="Preguntando a Amex…" />}>
        <Owed card={amex} owed={owed} />
      </Suspense>
      {/* Ricardo, 14/12/2026: saldo de la cuenta menos lo adeudado en la Amex. */}
      <Suspense fallback={<StatCard {...diff} value={<Pulse />} note="Calculando…" />}>
        <Difference card={diff} account={account} balances={linked ? balances : Promise.resolve([])} owed={owed} />
      </Suspense>
    </div>
  );
}

async function Difference({
  card,
  account,
  balances,
  owed,
}: {
  card: CardBase;
  account: string;
  balances: Promise<LiveBalance[]>;
  owed: Promise<AmexOwed>;
}) {
  const [list, o] = await Promise.all([balances, owed]);
  const ok = list.filter((b) => b.ok);
  const complete = ok.length > 0 && ok.length === list.length && o.ok;
  if (!complete) return <StatCard {...card} value="—" note="Falta el saldo o lo adeudado" />;
  const value = Math.round((ok.reduce((s, b) => s + b.balance, 0) - o.amount) * 100) / 100;
  return (
    <StatCard
      {...card}
      value={<AnimatedNumber value={value} kind="amount" />}
      valueClassName={cn(value < 0 && "text-negative")}
      note={value < 0 ? `Falta en ${account} para cubrir la Amex` : `${account} menos lo adeudado en la Amex`}
    />
  );
}

async function Balance({ card, balances }: { card: CardBase; balances: Promise<LiveBalance[]> }) {
  const list = await balances;
  const ok = list.filter((b) => b.ok);
  const failed = list.filter((b) => !b.ok);
  const total = ok.reduce((s, b) => s + b.balance, 0);
  const at = ok.length === 1 ? when(ok[0].at) : null;
  const error = failed[0]?.error ?? (list.length === 0 ? "No se ha podido leer el saldo." : null);
  return (
    <StatCard
      {...card}
      value={ok.length ? <AnimatedNumber value={total} kind="amount" /> : "—"}
      valueClassName={cn(ok.length && total < 0 && "text-negative")}
      note={
        error ? (
          <span className="line-clamp-2 text-warning" title={error}>
            {ok.length ? `Falta ${failed.length === 1 ? "una cuenta" : `${failed.length} cuentas`}: ${error}` : error}
          </span>
        ) : ok.length > 1 ? (
          `${ok.length} cuentas`
        ) : (
          `Del banco${at ? ` · ${at}` : ", ahora"}`
        )
      }
    />
  );
}

/** Más de 24 horas desde que Sumanza leyó la Amex. */
const stale = (iso: string | null) => !!iso && Date.now() - new Date(iso).getTime() > 24 * 3600_000;

async function Owed({ card, owed }: { card: CardBase; owed: Promise<AmexOwed> }) {
  const o = await owed;
  return (
    <StatCard
      {...card}
      value={o.ok ? <AnimatedNumber value={o.amount} kind="amount" /> : "—"}
      note={
        o.ok ? (
          stale(o.updatedAt) ? (
            // Sumanza lleva más de un día sin leer la Amex: el dato puede no estar al día.
            <span className="line-clamp-2 text-warning">Sin actualizar desde el {when(o.updatedAt)}: ábrelo en Sumanza</span>
          ) : (
            `Según Amex${when(o.updatedAt) ? ` · ${when(o.updatedAt)}` : ""}`
          )
        ) : (
          <span className="line-clamp-2 text-warning">{o.error}</span>
        )
      }
    />
  );
}

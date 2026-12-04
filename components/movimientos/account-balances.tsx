"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { confirmTransferAction } from "@/app/(app)/movimientos/pagos-actions";
import type { TransferProposal } from "@/lib/calc/pagos";
import Link from "next/link";
import { Landmark } from "lucide-react";
import { AnimatedNumber } from "@/components/resumen/animated-number";
import { SectionIcon } from "@/components/resumen/stat-card";
import type { AmexControl, BalanceAccount, LiveBalance } from "@/lib/data";
import { ACCOUNT_TYPES } from "@/lib/labels";
import { formatAmount, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const typeLabel = (t: string | null) => (t && t in ACCOUNT_TYPES ? ACCOUNT_TYPES[t as keyof typeof ACCOUNT_TYPES] : null);

/** «2026-12-03T10:15:00Z» → «03/12/2026 10:15»; solo fecha si no trae hora. */
function when(at: string | null) {
  if (!at) return null;
  const d = new Date(at);
  if (!/T\d{2}:\d{2}/.test(at) || Number.isNaN(d.getTime())) return formatDate(at);
  return `${formatDate(at)} ${d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })}`;
}

const Pulse = ({ className }: { className?: string }) => (
  <span aria-hidden className={cn("inline-block animate-pulse rounded-md bg-border motion-reduce:animate-none", className)} />
);

/**
 * Saldo en cuenta: el saldo real de cada cuenta del Balance, pedido al banco
 * (Enable Banking). Nunca se usan los saldos de los extractos (son datos
 * antiguos). Las cuentas sin conexión salen como «Sin conectar» con enlace a
 * Bancos; si el banco falla, se ve el motivo. Los préstamos no suman al total.
 * `bank` llega después de pintar la página (promesa desde el servidor).
 */
export function AccountBalances({ accounts, bank }: { accounts: BalanceAccount[]; bank: Promise<LiveBalance[]> }) {
  const [live, setLive] = useState<Map<string, LiveBalance> | null>(null);
  useEffect(() => {
    let alive = true;
    // La promesa que llega del servidor es un «thenable» de React: su then() no encadena.
    Promise.resolve(bank)
      .then((v) => alive && setLive(new Map(v.map((b) => [b.id, b]))))
      .catch(() => alive && setLive(new Map()));
    return () => {
      alive = false;
    };
  }, [bank]);

  if (!accounts.length) return null;
  const linked = accounts.filter((a) => a.linked);
  const read = linked.flatMap((a) => {
    const b = live?.get(a.id);
    return b?.ok ? [{ a, b }] : [];
  });
  const counted = read.filter(({ a }) => a.type !== "loan");
  const total = counted.reduce((s, { b }) => s + b.balance, 0);
  const missing = linked.filter((a) => a.type !== "loan" && !live?.get(a.id)?.ok).length;

  return (
    <section className="fc-float mb-4 p-4 lg:mb-6 lg:p-5" aria-labelledby="saldo-title" aria-busy={live === null}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="saldo-title" className="flex items-center gap-2 text-sm font-bold">
          <SectionIcon icon={Landmark} tone="var(--series-savings)" />
          Saldo en cuenta
          <span className="ml-1 text-xs font-medium text-muted-foreground">del banco, ahora</span>
        </h2>
        {linked.some((a) => a.type !== "loan") && (
          <div className="sm:text-right">
            <p className={cn("text-[22px] leading-tight font-extrabold tracking-tight tabular-nums lg:text-[26px]", total < 0 && "text-warning")}>
              {live === null ? <Pulse className="h-7 w-32" /> : counted.length ? <AnimatedNumber value={total} kind="amount" /> : "—"}
            </p>
            {live !== null && (missing > 0 || linked.length > counted.length) && (
              <p className="text-xs text-muted-foreground">
                {[missing > 0 && `falta ${missing === 1 ? "1 cuenta" : `${missing} cuentas`}`, linked.some((a) => a.type === "loan") && "sin préstamos"]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>
        )}
      </div>

      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {accounts.map((a) => {
          const b = live?.get(a.id);
          const sub = [a.bank, typeLabel(a.type)].filter(Boolean).join(" · ");
          let detail: React.ReactNode;
          let value: React.ReactNode = null;
          if (!a.linked) {
            detail = (
              <>
                No la tienes conectada ·{" "}
                <Link href="/movimientos/bancos" className="font-semibold text-brand hover:underline">
                  Conectar →
                </Link>
              </>
            );
          } else if (live === null) {
            detail = "Preguntando al banco…";
            value = <Pulse className="h-4 w-20" />;
          } else if (!b) {
            detail = <span className="text-warning">El banco no ha contestado.</span>;
          } else if (!b.ok) {
            detail = (
              <span className="text-warning" title={b.error}>
                {b.error}
              </span>
            );
          } else {
            detail = when(b.at) ? `a ${when(b.at)}` : "ahora";
            value = <AnimatedNumber value={b.balance} kind="amount" />;
          }
          return (
            <li key={a.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-track px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{a.name}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground tabular-nums">
                  {sub && `${sub} · `}
                  {detail}
                </p>
              </div>
              {value && (
                <p
                  className={cn(
                    "shrink-0 text-sm font-bold tabular-nums",
                    a.type === "loan" ? "text-muted-foreground" : b?.ok && b.balance < 0 && "text-warning",
                  )}
                >
                  {value}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const short = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** Día aproximado del cargo de un periodo que cierra en `to` (el 2 del mes siguiente). */
function chargeDay(to: string) {
  const m = Number(to.slice(5, 7));
  return `2 de ${MONTH_NAMES[m % 12]}`;
}

/**
 * Movimientos › Casa: control de la cuenta principal (Sabadell Gasto) y la
 * Amex, que se carga en ella (decisión de Ricardo, 04/12/2026):
 * - saldo actual, pedido al banco al abrir la página;
 * - Amex del periodo en curso: gastado acumulado, y por persona lo gastado, lo
 *   traspasado y lo pendiente de traspaso (la marca de la pestaña Amex); lo de
 *   Casa no lleva traspaso;
 * - previsión: saldo − cargos de la Amex por cobrar + traspasos que faltan;
 * - comprobación del último recibo frente a lo apuntado.
 */
export function CasaControl({
  account,
  balance,
  control,
  proposals,
  today,
}: {
  account: { name: string; bank: string | null };
  /** Traspasos que cubren exactamente gastos pendientes de la Amex (para confirmar). */
  proposals: TransferProposal[];
  /** null = la cuenta no está conectada a ningún banco. */
  balance: Promise<LiveBalance | null>;
  control: AmexControl;
  today: string;
}) {
  const [state, setState] = useState<{ done: false } | { done: true; value: LiveBalance | null }>({ done: false });
  useEffect(() => {
    let alive = true;
    // La promesa que llega del servidor es un «thenable» de React: su then() no encadena.
    Promise.resolve(balance)
      .then((value) => alive && setState({ done: true, value }))
      .catch(() => alive && setState({ done: true, value: { id: "", ok: false, error: "No se ha podido leer el saldo." } }));
    return () => {
      alive = false;
    };
  }, [balance]);

  const v = state.done ? state.value : null;
  let detail: React.ReactNode;
  if (!state.done) detail = "Preguntando al banco…";
  else if (!v)
    detail = (
      <>
        Sin conectar al banco ·{" "}
        <Link href="/movimientos/bancos" className="font-semibold text-brand hover:underline">
          Conectar →
        </Link>
      </>
    );
  else if (!v.ok) detail = <span className="text-warning">{v.error}</span>;
  else detail = when(v.at) ? `Saldo del banco, a ${when(v.at)}` : "Saldo del banco, ahora";

  const { current: cur, previous: prev } = control;
  const people = [
    ["Ricardo", cur.ricardo],
    ["Andrea", cur.andrea],
  ] as const;
  const owed = people.reduce((s, [, p]) => s + p.pending, 0);
  // Recibo del periodo anterior aún sin cobrar (ya cerrado y sin cargo en la cuenta).
  const prevPending = !prev.receipt && today > prev.to && prev.total > 0 ? prev.total : 0;
  const charges = cur.total + prevPending;
  const after = v?.ok ? v.balance - charges + owed : null;
  const diff = prev.receipt ? Math.round((prev.receipt.amount - prev.total) * 100) / 100 : 0;

  return (
    <section className="fc-float mb-4 p-4 lg:mb-6 lg:p-5" aria-labelledby="saldo-title" aria-busy={!state.done}>
      {/* Saldo actual */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          <SectionIcon icon={Landmark} tone="var(--series-savings)" />
          <div className="min-w-0">
            <h2 id="saldo-title" className="text-sm font-bold">
              {account.name} · saldo actual
            </h2>
            <p className="text-xs text-muted-foreground tabular-nums">{detail}</p>
          </div>
        </div>
        {(!state.done || v?.ok) && (
          <p className={cn("text-[28px] leading-none font-extrabold tracking-[-0.02em] tabular-nums lg:text-[34px]", v?.ok && v.balance < 0 && "text-warning")}>
            {v?.ok ? <AnimatedNumber value={v.balance} kind="amount" /> : <Pulse className="h-8 w-40" />}
          </p>
        )}
      </div>

      {/* Amex del periodo */}
      <div className="mt-4 border-t pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="text-sm font-bold">
            Amex · {short(cur.from)} – {short(cur.to)}
            <span className="ml-2 text-xs font-medium text-muted-foreground">se carga hacia el {chargeDay(cur.to)}</span>
          </h3>
          <p className="text-sm text-muted-foreground">
            Gastado <span className="text-lg font-extrabold text-foreground tabular-nums"><AnimatedNumber value={cur.total} kind="amount" /></span>
          </p>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-3">
          {people.map(([name, p]) => {
            const missing = p.pending;
            return (
              <li key={name} className="rounded-xl bg-track px-3 py-2.5 text-xs tabular-nums">
                <p className="text-sm font-semibold">{name}</p>
                <p className="mt-1 flex justify-between gap-2 text-muted-foreground">
                  Gastado <span className="font-semibold text-foreground">{formatAmount(p.spent)}</span>
                </p>
                <p className="flex justify-between gap-2 text-muted-foreground">
                  Traspasado <span className="font-semibold text-foreground">{formatAmount(p.spent - p.pending)}</span>
                </p>
                <p className={cn("mt-1 flex justify-between gap-2 font-bold", missing > 0.005 ? "text-warning" : "text-positive")}>
                  {missing > 0.005 ? "Pendiente de traspaso" : "Al día"}
                  <span>{missing > 0.005 ? formatAmount(missing) : "✓"}</span>
                </p>
              </li>
            );
          })}
          <li className="rounded-xl bg-track px-3 py-2.5 text-xs tabular-nums">
            <p className="text-sm font-semibold">Casa</p>
            <p className="mt-1 flex justify-between gap-2 text-muted-foreground">
              Gastado <span className="font-semibold text-foreground">{formatAmount(cur.casa)}</span>
            </p>
            <p className="text-muted-foreground">Compras y puntuales: sin traspaso, lo paga la cuenta.</p>
          </li>
        </ul>
      </div>

      {proposals.length > 0 && <TransferProposals proposals={proposals} />}

      {/* Previsión y último recibo */}
      <dl className="mt-4 grid gap-1.5 border-t pt-4 text-sm tabular-nums">
        {prevPending > 0 && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Recibo del {short(prev.from)} – {short(prev.to)}, por cobrar</dt>
            <dd className="font-semibold">−{formatAmount(prevPending)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Cargo de la Amex que viene (lo apuntado hasta hoy)</dt>
          <dd className="font-semibold">−{formatAmount(cur.total)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Traspasos pendientes (Ricardo y Andrea)</dt>
          <dd className="font-semibold">+{formatAmount(owed)}</dd>
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-3 border-t pt-2">
          <dt className="font-bold">Quedará después del cargo</dt>
          <dd className={cn("text-lg font-extrabold", after !== null && after < 0 && "text-warning")}>
            {after !== null ? <AnimatedNumber value={after} kind="amount" /> : state.done ? "—" : <Pulse className="h-5 w-24" />}
          </dd>
        </div>
        {prev.receipt && (
          <p className={cn("mt-2 text-xs", Math.abs(diff) < 1 ? "text-muted-foreground" : "text-warning")}>
            Recibo del {formatDate(prev.receipt.date)}: {formatAmount(prev.receipt.amount)} · apuntado en la Amex del {short(prev.from)} al {short(prev.to)}:{" "}
            {formatAmount(prev.total)} ·{" "}
            {Math.abs(diff) < 1
              ? "cuadra"
              : diff > 0
                ? `faltan ${formatAmount(diff)} por apuntar`
                : `hay ${formatAmount(-diff)} apuntados de más`}
          </p>
        )}
      </dl>
    </section>
  );
}

/**
 * Traspasos por casar: cada traspaso de Ricardo o Andrea a Casa que suma
 * exactamente uno o varios gastos suyos de la Amex pendientes de traspaso.
 * «Marcar como traspasado» los marca y los enlaza al traspaso (no se vuelve a
 * proponer). Si no es para eso, se deja sin tocar.
 */
function TransferProposals({ proposals }: { proposals: TransferProposal[] }) {
  return (
    <div className="mt-4 border-t pt-4">
      <h3 className="text-sm font-bold">Traspasos por casar</h3>
      <p className="text-xs text-muted-foreground">
        Han llegado traspasos que suman exactamente gastos de la Amex pendientes. Si son para eso, márcalos.
      </p>
      <ul className="mt-3 grid gap-2 lg:grid-cols-2">
        {proposals.map((p) => (
          <ProposalItem key={p.transfer.id} proposal={p} />
        ))}
      </ul>
    </div>
  );
}

function ProposalItem({ proposal: { transfer, expenses } }: { proposal: TransferProposal }) {
  const [busy, start] = useTransition();
  const who = transfer.person === "ricardo" ? "Ricardo" : "Andrea";
  const confirm = () =>
    start(async () => {
      const res = await confirmTransferAction(
        transfer.id,
        expenses.map((e) => e.id),
      );
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.count === 1 ? "1 gasto marcado como traspasado" : `${res.count} gastos marcados como traspasados`);
    });
  return (
    <li className="flex flex-col gap-2 rounded-xl bg-track px-3 py-2.5 text-xs tabular-nums">
      <p className="flex justify-between gap-2 text-sm">
        <span className="font-semibold">
          Traspaso de {who} · {formatDate(transfer.date)}
        </span>
        <span className="font-bold">+{formatAmount(transfer.amount)}</span>
      </p>
      <ul className="space-y-0.5 text-muted-foreground">
        {expenses.map((e) => (
          <li key={e.id} className="flex justify-between gap-2">
            <span className="min-w-0 truncate">
              {formatDate(e.date)} · {e.description || "Sin descripción"}
            </span>
            <span className="shrink-0">{formatAmount(e.amount)}</span>
          </li>
        ))}
      </ul>
      <Button size="sm" variant="outline" className="h-9 self-end rounded-lg" onClick={confirm} disabled={busy}>
        {busy ? "Marcando…" : expenses.length === 1 ? "Marcar como traspasado" : `Marcar los ${expenses.length} como traspasados`}
      </Button>
    </li>
  );
}

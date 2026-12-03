"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Landmark } from "lucide-react";
import { AnimatedNumber } from "@/components/resumen/animated-number";
import { SectionIcon } from "@/components/resumen/stat-card";
import type { BalanceAccount, LiveBalance } from "@/lib/data";
import { ACCOUNT_TYPES } from "@/lib/labels";
import { formatDate } from "@/lib/format";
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

/**
 * Movimientos › Casa: tarjeta con el saldo actual de la cuenta principal
 * (Sabadell Gasto) y nada más, pedido al banco al abrir la página. Mientras,
 * un hueco animado; si el banco falla o la cuenta no está conectada, el motivo.
 */
export function MainBalanceCard({
  account,
  balance,
}: {
  account: { name: string; bank: string | null };
  /** null = la cuenta no está conectada a ningún banco. */
  balance: Promise<LiveBalance | null>;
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
  else detail = when(v.at) ? `Del banco, a ${when(v.at)}` : "Del banco, ahora";

  return (
    <section
      className="fc-float mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 lg:mb-6 lg:p-5"
      aria-labelledby="saldo-title"
      aria-busy={!state.done}
    >
      <div className="flex min-w-0 items-center gap-3">
        <SectionIcon icon={Landmark} tone="var(--series-savings)" />
        <div className="min-w-0">
          <h2 id="saldo-title" className="text-sm font-bold">
            Saldo actual · {account.name}
          </h2>
          <p className="text-xs text-muted-foreground tabular-nums">{detail}</p>
        </div>
      </div>
      {(!state.done || v?.ok) && (
        <p
          className={cn(
            "text-[28px] leading-none font-extrabold tracking-[-0.02em] tabular-nums lg:text-[34px]",
            v?.ok && v.balance < 0 && "text-warning",
          )}
        >
          {v?.ok ? <AnimatedNumber value={v.balance} kind="amount" /> : <Pulse className="h-8 w-40" />}
        </p>
      )}
    </section>
  );
}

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
import type { BalanceAccount, LiveBalance } from "@/lib/data";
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

/**
 * Traspasos por casar: cada traspaso de Ricardo o Andrea a Casa que suma
 * exactamente uno o varios gastos suyos de la Amex pendientes de traspaso.
 * «Marcar como traspasado» los marca y los enlaza al traspaso (no se vuelve a
 * proponer). Si no es para eso, se deja sin tocar.
 */
export function TransferProposals({ proposals }: { proposals: TransferProposal[] }) {
  if (!proposals.length) return null;
  return (
    <section className="fc-float mb-4 p-4 lg:mb-6 lg:p-5" aria-labelledby="proposals-title">
      <h2 id="proposals-title" className="text-sm font-bold">Traspasos por casar</h2>
      <p className="text-xs text-muted-foreground">
        Han llegado traspasos que suman exactamente gastos de la Amex pendientes. Si son para eso, márcalos.
      </p>
      <ul className="mt-3 grid gap-2 lg:grid-cols-2">
        {proposals.map((p) => (
          <ProposalItem key={p.transfer.id} proposal={p} />
        ))}
      </ul>
    </section>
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

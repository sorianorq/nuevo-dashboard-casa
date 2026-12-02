"use client";

import { SectionIcon } from "@/components/resumen/stat-card";
import { ArrowLeftRight, CreditCard, RefreshCw, Scale } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatAmount, formatDate, formatDayHeading } from "@/lib/format";
import { todayIso } from "@/lib/months";
import { amexPayer, PAID_BY_LABEL, type Payment } from "@/lib/calc/pagos";
import { OWNER_LABEL, type Owner } from "@/lib/balance";
import type { AmexData } from "@/lib/data/pagos";
import { addSumanzaChargeAction, markTransferredAction } from "@/app/(app)/movimientos/pagos-actions";
import type { LiveMovement, LiveRow } from "@/lib/amex/link";
import type { SumanzaRecord } from "@/lib/amex/sumanza";
import { PaymentForm, type PaymentFormProps } from "./payment-form";

type Shared = Omit<PaymentFormProps, "payment" | "onDone" | "onCancel" | "idPrefix">;

type Props = Shared & {
  data: Omit<AmexData, "concepts" | "conceptsComplete" | "history">;
  /** Lista del mes: movimientos de Sumanza enlazados con los gastos guardados. */
  rows: LiveRow[];
  live: { ok: true; updatedAt: string | null } | { ok: false; error: string };
  /** Mes en pantalla, para el título del formulario. */
  monthLabel: string;
  /** Selector de mes (servidor); null si la página lo pone junto a las pestañas. */
  monthNav: React.ReactNode;
};

const NO_CONCEPT = "__none";
const SUPER = "__super";

/** Pagos · American Express (compartida). */
export function AmexView({ data, rows, live, monthLabel, monthNav, ...shared }: Props) {
  const [editing, setEditing] = useState<{ payment: Payment | null; key: number } | null>(null);
  const [adding, setAdding] = useState<LiveMovement | null>(null);

  const describe = (p: Payment) =>
    p.purchaseId && !p.conceptId ? "Supermercado" : ((p.conceptId && data.refs[p.conceptId]?.name) || "Sin concepto");
  // «Quién lo paga»: Ricardo / Andrea (traspasan) o Casa (sin traspaso).
  const balance = (p: Payment) => OWNER_LABEL[amexPayer(p)];
  useLiveRefresh();

  return (
    <>
      {monthNav && <div className="mb-5 lg:mb-6">{monthNav}</div>}

      {/* Móvil: datos clave, pendientes, lista. Ordenador: pendientes a la izquierda. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-5">
        <div className="contents lg:flex lg:flex-col lg:gap-5">
          <PendingCard
            pending={data.pending}
            total={data.pendingTotal}
            describe={describe}
            balance={balance}
            onOpen={(p) => setEditing({ payment: p, key: Date.now() })}
          />
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-5">
          <Kpis data={data} monthLabel={monthLabel} />
          <CycleCard cycle={data.cycle} />
          <TransfersCard cycle={data.cycle} transfers={data.transfers} />
        </div>

        {/* Registro de Sumanza: tabla central, a todo el ancho. */}
        <div className="order-3 lg:order-none lg:col-span-2">
          <ExpenseList
            rows={rows}
            live={live}
            describe={describe}
            balance={balance}
            onOpen={(p) => setEditing({ payment: p, key: Date.now() })}
            onAdd={setAdding}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => setEditing({ payment: null, key: Date.now() })}
        aria-label="Nuevo gasto de la Amex"
        className="fixed right-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 flex h-12 items-center gap-1.5 rounded-full bg-brand pr-5 pl-4 text-[15px] font-bold text-primary-foreground shadow-lg ring-4 ring-background transition-transform hover:scale-[1.03] active:scale-95 lg:right-6 lg:bottom-22 lg:text-sm"
      >
        <Plus className="size-5" aria-hidden />
        Amex
      </button>

      {adding && <AddMissingDialog movement={adding} onClose={() => setAdding(null)} />}

      {editing && (
        <EditDialog
          key={editing.key}
          payment={editing.payment}
          shared={shared}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function Kpis({ data, monthLabel }: { data: Props["data"]; monthLabel: string }) {
  const owners: Owner[] = ["casa", "ricardo", "andrea"];
  return (
    <section aria-label={`Datos clave de ${monthLabel}`} className="order-1 fc-float p-4 lg:order-none lg:p-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <SectionIcon icon={CreditCard} tone="var(--series-expense)" />
            Gastado en el mes
          </h2>
          <p className="truncate text-2xl font-extrabold tabular-nums">{formatAmount(data.spent)}</p>
        </div>
        <div className="min-w-0 border-l pl-3">
          <h2 className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <SectionIcon icon={ArrowLeftRight} />
            Pendiente de traspaso
          </h2>
          <p className="truncate text-2xl font-extrabold text-brand tabular-nums">{formatAmount(data.pendingTotal)}</p>
        </div>
      </div>
      <ul className="mt-3.5 grid grid-cols-3 gap-2">
        {owners.map((o) => (
          <li key={o} className="min-w-0 rounded-[10px] bg-brand-soft px-2.5 py-2">
            <span className="block text-xs text-muted-foreground">{o === "casa" ? "Casa (sin traspaso)" : OWNER_LABEL[o]}</span>
            <span className="block truncate text-sm font-bold tabular-nums">{formatAmount(data.byPayer[o])}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PendingCard({
  pending,
  total,
  describe,
  balance,
  onOpen,
}: {
  pending: Payment[];
  total: number;
  describe: (p: Payment) => string;
  balance: (p: Payment) => string;
  onOpen: (p: Payment) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, start] = useTransition();
  const chosen = pending.filter((p) => selected.has(p.id));
  const chosenTotal = Math.round(chosen.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  const all = pending.length > 0 && chosen.length === pending.length;

  const mark = () =>
    start(async () => {
      const res = await markTransferredAction(chosen.map((p) => p.id));
      if (!res.ok) return void toast.error(res.error);
      start(() => {
        toast.success(res.count === 1 ? "1 gasto marcado como traspasado" : `${res.count} gastos marcados como traspasados`);
        setSelected(new Set());
      });
    });

  return (
    <section aria-labelledby="pending-title" className="order-2 fc-float p-4 lg:order-none lg:p-5">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 id="pending-title" className="text-base font-bold lg:text-[17px]">
          Pendiente de traspaso
          <span className="block text-sm font-semibold text-muted-foreground tabular-nums">
            {pending.length === 1 ? "1 gasto" : `${pending.length} gastos`} · {formatAmount(total)}
          </span>
        </h2>
        {pending.length > 1 && (
          <button
            type="button"
            onClick={() => setSelected(all ? new Set() : new Set(pending.map((p) => p.id)))}
            className="min-h-11 shrink-0 px-1 text-xs font-bold text-brand"
          >
            {all ? "Quitar todos" : "Elegir todos"}
          </button>
        )}
      </div>
      {pending.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">No hay nada pendiente.</p>
      ) : (
        <ul>
          {pending.map((p) => (
            <li key={p.id} className="flex items-center gap-3 border-b last:border-b-0">
              <input
                type="checkbox"
                aria-label={`Elegir ${p.description} de ${formatDate(p.date)}, ${formatAmount(p.amount)}`}
                checked={selected.has(p.id)}
                onChange={(e) =>
                  setSelected((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(p.id);
                    else next.delete(p.id);
                    return next;
                  })
                }
                className="size-5 shrink-0 accent-brand"
              />
              <button
                type="button"
                onClick={() => onOpen(p)}
                className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-1.5 text-left hover:bg-accent"
              >
                <span className="w-11 shrink-0 text-[13px] text-muted-foreground tabular-nums">{formatDate(p.date).slice(0, 5)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.description || "Sin descripción"}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {balance(p)} · {describe(p)}
                  </span>
                </span>
                <span className="text-[15px] font-bold tabular-nums">{formatAmount(p.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {pending.length > 0 && (
        <Button variant="outline" disabled={!chosen.length || busy} onClick={mark} className="mt-3 h-11 w-full">
          {busy
            ? "Guardando…"
            : chosen.length
              ? `Marcar como traspasados (${chosen.length} · ${formatAmount(chosenTotal)})`
              : "Marcar como traspasados"}
        </Button>
      )}
    </section>
  );
}

/** «2026-11-30» → «30/11/2026». */
const dmy = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** Solo el nombre de pila del titular: «RICARDO …» → «Ricardo». */
const firstName = (name: string | null) => {
  const first = name?.trim().split(/\s+/)[0]?.toLowerCase();
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : null;
};

/**
 * Columnas de la tabla (Ricardo, 02/12/2026: Fecha, Descripción, Importe y
 * Titular), con el valor tal como lo da Sumanza.
 */
const SUMANZA_COLUMNS: {
  key: string;
  label: string;
  right?: boolean;
  mono?: boolean;
  get: (r: SumanzaRecord) => string | null;
}[] = [
  { key: "bookingDate", label: "Fecha", mono: true, get: (r) => dmy(r.bookingDate) },
  { key: "description", label: "Descripción", get: (r) => r.description },
  { key: "amount", label: "Importe", right: true, mono: true, get: (r) => (r.amount ? RAW.format(Number(r.amount)) : null) },
  { key: "holder", label: "Titular", get: (r) => firstName(r.holderName) },
];

/** Importe con signo y céntimos, como viene en el registro (cargo negativo). */
const RAW = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });

/** Celdas de un gasto que solo está en la app (sin registro en Sumanza). */
const appCell = (key: string, p: Payment): string | null =>
  key === "bookingDate" ? dmy(p.date) : key === "description" ? p.description : key === "amount" ? RAW.format(-p.amount) : key === "holder" ? (p.paidBy ? PAID_BY_LABEL[p.paidBy] : null) : null;

const MISSING = "__missing";
const CREDIT = "__credit";

function ExpenseList({
  rows,
  live,
  describe,
  balance,
  onOpen,
  onAdd,
}: {
  rows: LiveRow[];
  live: Props["live"];
  describe: (p: Payment) => string;
  balance: (p: Payment) => string;
  onOpen: (p: Payment) => void;
  onAdd: (m: LiveMovement) => void;
}) {
  const [query, setQuery] = useState("");
  const [who, setWho] = useState<Owner | "">("");
  const [concept, setConcept] = useState("");
  const [onlyPending, setOnlyPending] = useState(false);

  const paymentOf = (r: LiveRow) => (r.kind === "linked" || r.kind === "app" ? r.payment : null);
  const keyOf = (r: LiveRow) => {
    const p = paymentOf(r);
    if (!p) return r.kind === "credit" ? CREDIT : MISSING;
    return p.purchaseId && !p.conceptId ? SUPER : (p.conceptId ?? NO_CONCEPT);
  };
  const labelOf = (r: LiveRow) => {
    const p = paymentOf(r);
    if (p) return describe(p);
    return r.kind === "credit" ? "Abono" : "Sin apuntar";
  };
  /** Quién lo paga: el del gasto guardado o, si falta, el titular de la tarjeta. */
  const whoOf = (r: LiveRow) => {
    const p = paymentOf(r);
    if (p) return balance(p);
    return r.kind !== "app" && r.movement.holder ? OWNER_LABEL[r.movement.holder] : "";
  };
  const dateOf = (r: LiveRow) => (r.kind === "app" ? r.payment.date : r.movement.date);
  const amountOf = (r: LiveRow) => (r.kind === "app" ? r.payment.amount : r.movement.amount);
  const textOf = (r: LiveRow) => (r.kind === "app" ? r.payment.description : r.movement.description);
  const cardOf = (r: LiveRow) => (r.kind === "app" ? null : r.movement.card);

  const conceptOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of rows) m.set(keyOf(r), keyOf(r) === NO_CONCEPT ? "Sin concepto" : labelOf(r));
    return [...m].sort((a, b) => a[1].localeCompare(b[1], "es"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, describe]);

  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => {
    const p = paymentOf(r);
    const text = [textOf(r), p?.description, p?.comment, cardOf(r)].filter(Boolean).join(" ").toLowerCase();
    return (
      (!q || text.includes(q)) &&
      (!who || whoOf(r) === OWNER_LABEL[who]) &&
      (!concept || keyOf(r) === concept) &&
      (!onlyPending || !!p?.pending)
    );
  });
  // Cargos de la tarjeta (Sumanza) y, aparte, lo que solo está en la app: sumarlos juntos
  // contaría dos veces lo apuntado a mano con otro importe. Los abonos no restan.
  const sum = (list: LiveRow[]) => Math.round(list.reduce((s, r) => s + amountOf(r), 0) * 100) / 100;
  const cardRows = shown.filter((r) => r.kind === "linked" || r.kind === "missing");
  const appRows = shown.filter((r) => r.kind === "app");
  const missing = rows.filter((r) => r.kind === "missing").length;
  const filtered = shown.length !== rows.length;

  const days = new Map<string, LiveRow[]>();
  for (const r of shown) days.set(dateOf(r), [...(days.get(dateOf(r)) ?? []), r]);

  const open = (r: LiveRow) => {
    const p = paymentOf(r);
    if (p) onOpen(p);
    else if (r.kind === "missing") onAdd(r.movement);
  };
  const rowKey = (r: LiveRow) => (r.kind === "app" ? `p-${r.payment.id}` : `m-${r.movement.id}`);
  /** Segunda línea: quién paga · concepto (o el estado si no está en la app). */
  const subline = (r: LiveRow) => [whoOf(r), labelOf(r)].filter(Boolean).join(" · ");
  const warn = (r: LiveRow) => {
    const p = paymentOf(r);
    return r.kind === "missing" || (!!p && !p.conceptId && !p.purchaseId);
  };

  const select = "h-11 rounded-xl border bg-surface px-3 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <section aria-labelledby="list-title" className="order-3 space-y-3 lg:order-none">
      <h2 id="list-title" className="text-base font-bold lg:text-[17px]">
        {live.ok ? "Movimientos de la tarjeta (Sumanza)" : "Gastos del mes"}
      </h2>
      <SourceNote live={live} missing={missing} />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <label className="col-span-2 flex h-11 min-w-0 items-center sm:flex-[1_1_12rem] gap-2 rounded-xl border bg-surface px-3 text-muted-foreground">
          <Search className="size-4 shrink-0" aria-hidden />
          <Input
            type="search"
            placeholder="Buscar"
            aria-label="Buscar movimientos"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 min-w-0 border-0 bg-transparent px-0 text-foreground shadow-none focus-visible:ring-0"
          />
        </label>
        <select aria-label="Lo paga" value={who} onChange={(e) => setWho(e.target.value as Owner | "")} className={cn(select, "min-w-0")}>
          <option value="">Lo paga: todos</option>
          <option value="casa">Casa</option>
          <option value="ricardo">Ricardo</option>
          <option value="andrea">Andrea</option>
        </select>
        <select aria-label="Concepto" value={concept} onChange={(e) => setConcept(e.target.value)} className={cn(select, "min-w-0 sm:max-w-56")}>
          <option value="">Concepto: todos</option>
          {conceptOptions.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <Chip active={onlyPending} onClick={() => setOnlyPending((v) => !v)} className="col-span-2 rounded-xl">
          Solo pendientes
        </Chip>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {live.ok ? (
          <>
            {cardRows.length === 1 ? "1 cargo" : `${cardRows.length} cargos`} en la tarjeta · {formatAmount(sum(cardRows))}
            {appRows.length > 0 && ` · ${appRows.length} solo en la app (${formatAmount(sum(appRows))})`}
          </>
        ) : (
          <>
            {appRows.length === 1 ? "1 gasto" : `${appRows.length} gastos`} · {formatAmount(sum(appRows))}
          </>
        )}
        {filtered && " (con filtros)"}
      </p>

      {shown.length === 0 ? (
        <p className="fc-float p-4 text-sm text-muted-foreground">
          {rows.length ? "Ningún movimiento con estos filtros." : "Sin movimientos de la Amex este mes."}
        </p>
      ) : (
        <>
          {/* Móvil: lista por día */}
          <div className="fc-float px-4 pt-1 pb-2 lg:hidden">
            {[...days].map(([day, list]) => (
              <div key={day}>
                <h3 className="pt-3 pb-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">{formatDayHeading(day)}</h3>
                <ul>
                  {list.map((r) => {
                    const clickable = r.kind !== "credit";
                    const inner = (
                      <>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{textOf(r) || "Sin descripción"}</span>
                          <span className={cn("block truncate text-xs", warn(r) ? "text-warning" : "text-muted-foreground")}>
                            {subline(r)}
                          </span>
                          {cardOf(r) && <span className="block truncate text-[11px] text-muted-foreground tabular-nums">{cardOf(r)}</span>}
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-0.5">
                          <span className={cn("text-[15px] font-bold tabular-nums", r.kind === "credit" && "text-positive")}>
                            {formatAmount(r.kind === "credit" ? -amountOf(r) : amountOf(r))}
                          </span>
                          <Tag row={r} />
                        </span>
                        {clickable && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                      </>
                    );
                    return (
                      <li key={rowKey(r)} className="border-b last:border-b-0">
                        {clickable ? (
                          <button type="button" onClick={() => open(r)} className="flex min-h-14 w-full items-center gap-3 py-1.5 text-left hover:bg-accent">
                            {inner}
                          </button>
                        ) : (
                          <div className="flex min-h-14 w-full items-center gap-3 py-1.5">{inner}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          {/* Ordenador: el registro de Sumanza; lo que hay en la app, debajo de la descripción. */}
          <div className="hidden overflow-x-auto fc-float lg:block">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  {SUMANZA_COLUMNS.map((c) => (
                    <th key={c.key} scope="col" className={cn("border-b px-3 py-3 whitespace-nowrap", c.right && "text-right")}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const clickable = r.kind !== "credit";
                  const rec = r.kind === "app" ? null : r.movement.record;
                  return (
                    <tr key={rowKey(r)} onClick={clickable ? () => open(r) : undefined} className={cn("align-top", clickable && "cursor-pointer hover:bg-accent")}>
                      {SUMANZA_COLUMNS.map((c) => {
                        // Gasto que solo está en la app: sus datos (importe con el signo de Sumanza: cargo en negativo).
                        const value = rec ? c.get(rec) : r.kind === "app" ? appCell(c.key, r.payment) : null;
                        return (
                          <td
                            key={c.key}
                            className={cn(
                              "border-b px-3 py-2.5",
                              c.right && "text-right",
                              c.mono && "tabular-nums",
                              c.key === "description" ? "w-full max-w-0 font-semibold" : "whitespace-nowrap",
                              c.key === "amount" && rec && Number(rec.amount) > 0 && "text-positive",
                              value == null && "text-muted-foreground",
                            )}
                          >
                            {c.key === "description" && clickable ? (
                              <button type="button" onClick={(e) => (e.stopPropagation(), open(r))} className="block max-w-full truncate text-left hover:underline">
                                {value ?? "—"}
                              </button>
                            ) : (
                              <span className={cn(c.key === "description" && "block truncate")}>{value ?? "—"}</span>
                            )}
                            {c.key === "description" && (
                              <span className="mt-0.5 flex items-center gap-2 text-[12px] font-normal">
                                <span className={cn("truncate", warn(r) ? "text-warning" : "text-muted-foreground")}>{subline(r)}</span>
                                <Tag row={r} />
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/** De dónde sale la lista: Sumanza en directo (y cuándo se actualizó) o, si falla, lo guardado. */
function SourceNote({ live, missing }: { live: Props["live"]; missing: number }) {
  if (!live.ok) {
    return (
      <p role="status" className="rounded-xl border border-warning/40 px-3 py-2 text-xs text-warning">
        {live.error} Se muestran los gastos guardados en la app.
      </p>
    );
  }
  const when = live.updatedAt
    ? new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }).format(
        new Date(live.updatedAt),
      )
    : null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <RefreshCw className="size-3.5 shrink-0" aria-hidden />
      <span>En directo desde Sumanza{when ? ` · actualizado el ${when}` : ""}</span>
      {missing > 0 && (
        <span className="font-semibold text-warning">
          · {missing === 1 ? "1 cargo sin apuntar" : `${missing} cargos sin apuntar`}
        </span>
      )}
    </p>
  );
}

function Tag({ row }: { row: LiveRow }) {
  if (row.kind === "missing") return <span className="text-[11px] font-bold text-warning">SIN APUNTAR</span>;
  if (row.kind === "credit") return <span className="text-[11px] font-bold text-positive">ABONO</span>;
  const p = row.payment;
  if (p.pending) return <span className="text-[11px] font-bold text-warning">PENDIENTE</span>;
  if (p.purchaseId) return <span className="text-[11px] font-bold text-brand">SUPERMERCADO</span>;
  if (row.kind === "app") return <span className="text-[11px] font-bold text-muted-foreground">SOLO EN LA APP</span>;
  return null;
}

/** Importe exacto del banco (con céntimos), para compararlo con lo apuntado. */
const EXACT = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

/** Cargo de Sumanza que no está en la app: se añade como los de la importación diaria. */
function AddMissingDialog({ movement, onClose }: { movement: LiveMovement; onClose: () => void }) {
  const [busy, start] = useTransition();
  const add = () =>
    start(async () => {
      const res = await addSumanzaChargeAction(movement.id);
      if (!res.ok) return void toast.error(res.error);
      start(() => {
        toast.success("Cargo añadido. Ponle concepto desde la lista.");
        onClose();
      });
    });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cargo sin apuntar</DialogTitle>
          <DialogDescription>Está en Sumanza pero no en la app.</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Fecha</dt>
          <dd className="tabular-nums">{formatDate(movement.date)}</dd>
          <dt className="text-muted-foreground">Descripción</dt>
          <dd className="break-words">{movement.description}</dd>
          <dt className="text-muted-foreground">Tarjeta</dt>
          <dd className="tabular-nums">{movement.card}</dd>
          <dt className="text-muted-foreground">Importe</dt>
          <dd className="font-bold tabular-nums">{EXACT.format(movement.amount)}</dd>
        </dl>
        <p className="text-sm text-muted-foreground">
          Se añade sin concepto, pendiente de traspaso y pagado por {movement.holder ? OWNER_LABEL[movement.holder] : "«otros»"}. Si ya lo
          apuntaste con otro importe, no lo añadas.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} className="h-11">
            Cancelar
          </Button>
          <Button onClick={add} disabled={busy} className="h-11 px-4">
            {busy ? "Añadiendo…" : "Añadir a la Amex"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({ payment, shared, onClose }: { payment: Payment | null; shared: Shared; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{payment ? "Editar gasto" : "Nuevo gasto"}</DialogTitle>
          <DialogDescription>
            {payment?.purchaseId ? "Compra de Supermercado pagada con Amex." : "American Express · cuenta en el Balance que elijas."}
          </DialogDescription>
        </DialogHeader>
        {payment?.purchaseId ? (
          <div className="space-y-3 text-sm">
            <p>
              {formatDate(payment.date)} · {payment.description} · <strong className="tabular-nums">{formatAmount(payment.amount)}</strong>
            </p>
            <p className="text-muted-foreground">
              Este gasto sale de una compra: se cambia o se borra desde Supermercado, y se actualiza aquí solo.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose} className="h-11">
                Cerrar
              </Button>
              <Link href={`/supermercado?mes=${payment.date.slice(0, 7)}`} className={cn(buttonVariants(), "h-11 px-4")}>
                Ir a Supermercado
              </Link>
            </div>
          </div>
        ) : (
          <PaymentForm {...shared} payment={payment} idPrefix="dlg" onDone={onClose} onCancel={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Cuadre en vivo del periodo de la Amex (del 27 al 26, se cobra hacia el 2):
 * por persona, lo gastado, lo ya traspasado a la cuenta de Casa y lo pendiente.
 */
function CycleCard({ cycle }: { cycle: Props["data"]["cycle"] }) {
  const short = (iso: string) => formatDate(iso).slice(0, 5);
  // Cerrado cuando ya ha pasado el día de corte.
  const closed = todayIso() > cycle.to;
  const people = [
    ["Ricardo", cycle.ricardo],
    ["Andrea", cycle.andrea],
  ] as const;
  return (
    <section aria-labelledby="cycle-title" className="order-2 fc-float p-4 lg:order-none lg:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="cycle-title" className="flex items-center gap-2 text-base font-bold">
          <SectionIcon icon={Scale} />
          Cuadre del periodo
        </h2>
        <p className="text-xs text-muted-foreground">
          {short(cycle.from)} – {short(cycle.to)} · {closed ? "cerrado" : "en curso"} · total {formatAmount(cycle.total)}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[20rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="pb-2 font-semibold">Lo paga</th>
              <th scope="col" className="pb-2 text-right font-semibold">Gastado</th>
              <th scope="col" className="pb-2 text-right font-semibold">Traspasado</th>
              <th scope="col" className="pb-2 text-right font-semibold">Pendiente</th>
            </tr>
          </thead>
          <tbody>
            {people.map(([name, c]) => (
              <tr key={name} className="border-t">
                <th scope="row" className="py-2 text-left font-semibold">{name}</th>
                <td className="py-2 text-right tabular-nums">{formatAmount(c.total)}</td>
                <td className="py-2 text-right text-positive tabular-nums">{formatAmount(c.transferred)}</td>
                <td className={cn("py-2 text-right font-bold tabular-nums", c.pending > 0 ? "text-warning" : "text-muted-foreground")}>
                  {formatAmount(c.pending)}
                </td>
              </tr>
            ))}
            <tr className="border-t text-muted-foreground">
              <th scope="row" className="py-2 text-left font-semibold">Casa (sin traspaso)</th>
              <td className="py-2 text-right tabular-nums">{formatAmount(cycle.casa)}</td>
              <td className="py-2 text-right">—</td>
              <td className="py-2 text-right">—</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * Gastado con la Amex en el periodo (del 27 al 26) frente a lo que cada uno ha
 * traspasado a la cuenta de Casa en ese mismo periodo (sin las transferencias
 * periódicas). Petición de Ricardo, 02/12/2026.
 */
function TransfersCard({ cycle, transfers }: { cycle: Props["data"]["cycle"]; transfers: Props["data"]["transfers"] }) {
  const short = (iso: string) => formatDate(iso).slice(0, 5);
  const people = [
    { name: "Ricardo", spent: cycle.ricardo.total, sent: transfers.ricardo },
    { name: "Andrea", spent: cycle.andrea.total, sent: transfers.andrea },
  ];
  const total = people.reduce((s, p) => s + (p.sent - p.spent), 0);
  return (
    <section aria-labelledby="transfers-title" className="order-2 fc-float p-4 lg:order-none lg:p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="transfers-title" className="flex items-center gap-2 text-base font-bold">
          <SectionIcon icon={ArrowLeftRight} />
          Gastado y traspasado a Casa
        </h2>
        <p className="text-xs text-muted-foreground">
          {short(cycle.from)} – {short(cycle.to)} · sin periódicas
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {people.map((p) => (
          <TransferPerson key={p.name} {...p} />
        ))}
      </ul>
      <p className="mt-3 flex items-center justify-between gap-3 border-t pt-3 text-sm">
        <span className="text-muted-foreground">Entre los dos</span>
        <DiffLabel diff={total} />
      </p>
    </section>
  );
}

/** Una persona: barras de gastado y traspasado a la misma escala, y la diferencia. */
function TransferPerson({ name, spent, sent }: { name: string; spent: number; sent: number }) {
  const max = Math.max(spent, sent, 0.01);
  const bars = [
    { label: "Gastado con la Amex", value: spent, color: "bg-series-expense" },
    { label: "Traspasado a Casa", value: sent, color: "bg-series-income" },
  ];
  return (
    <li className="rounded-[12px] bg-brand-soft/60 p-3.5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="font-bold">{name}</span>
        <DiffBadge diff={sent - spent} />
      </div>
      <dl className="space-y-2.5">
        {bars.map((b) => (
          <div key={b.label}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
              <dt className="text-muted-foreground">{b.label}</dt>
              <dd className="text-sm font-bold tabular-nums">{formatAmount(b.value)}</dd>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-track" aria-hidden="true">
              <div className={cn("h-full rounded-full", b.color)} style={{ width: `${(Math.max(b.value, 0) / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
    </li>
  );
}

const diffTone = (d: number) => (Math.abs(d) < 0.05 ? "even" : d < 0 ? "short" : "over");

/** Etiqueta de la diferencia: ✓ cuadrado, ▲ de más o ▼ por traspasar (no solo color). */
function DiffBadge({ diff }: { diff: number }) {
  const tone = diffTone(diff);
  return (
    <span
      className={cn(
        "rounded-full bg-surface px-2.5 py-1 text-xs font-bold tabular-nums",
        tone === "even" ? "text-muted-foreground" : tone === "short" ? "text-warning" : "text-positive",
      )}
    >
      <DiffText diff={diff} />
    </span>
  );
}

function DiffLabel({ diff }: { diff: number }) {
  const tone = diffTone(diff);
  return (
    <span className={cn("font-bold tabular-nums", tone === "even" ? "text-muted-foreground" : tone === "short" ? "text-warning" : "text-positive")}>
      <DiffText diff={diff} />
    </span>
  );
}

function DiffText({ diff }: { diff: number }) {
  const tone = diffTone(diff);
  if (tone === "even") return <>✓ Cuadrado</>;
  return tone === "short" ? <>▼ {formatAmount(-diff)} por traspasar</> : <>▲ {formatAmount(diff)} de más</>;
}

/**
 * «En vivo»: vuelve a pedir los datos cada 30 s mientras la pestaña está a la
 * vista y al volver a ella (así se ven los gastos apuntados
 * desde otro móvil u ordenador sin recargar).
 */
function useLiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const id = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [router]);
}

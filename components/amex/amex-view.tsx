"use client";

import { ChevronRight, RefreshCw, Search } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatAmount, formatDate, formatDayHeading } from "@/lib/format";
import { amexPayer, conceptLabel, type Payment } from "@/lib/calc/pagos";
import { OWNER_LABEL, type Owner } from "@/lib/balance";
import type { AmexData } from "@/lib/data/pagos";
import { addSumanzaChargeAction } from "@/app/(app)/balances/payments-actions";
import type { LiveMovement, LiveRow } from "@/lib/amex/link";
import type { SumanzaRecord } from "@/lib/amex/sumanza";
import { SimpleExpenseForm } from "@/components/pagos/simple-expense-form";

type Props = {
  data: AmexData;
  /** Lista del mes: movimientos de Sumanza enlazados con los gastos guardados. */
  rows: LiveRow[];
  live: { ok: true; updatedAt: string | null } | { ok: false; error: string };
  today: string;
};

const NO_CONCEPT = "__none";
const SUPER = "__super";

/**
 * Módulo Amex (decisión de Ricardo, 14/12/2026): registro aparte de los gastos
 * de la American Express, con quién lo paga, fecha, concepto y si está
 * pendiente de abonar a Casa. No suma en ningún Balance.
 */
export function AmexView({ data, rows, live, today }: Props) {
  const [editing, setEditing] = useState<{ payment: Payment | null; key: number } | null>(null);
  const [adding, setAdding] = useState<LiveMovement | null>(null);

  const describe = (p: Payment) =>
    p.purchaseId && !p.conceptId ? "Supermercado" : conceptLabel(p.conceptId ? data.refs[p.conceptId] : undefined, amexPayer(p));
  // Quién lo paga: Ricardo / Andrea (lo abonan a Casa) o Casa.
  const balance = (p: Payment) => OWNER_LABEL[amexPayer(p)];
  useLiveRefresh();

  return (
    <>
      {/* Ricardo, 14/12/2026: sin cuadros arriba; la tabla principal es la de gastos imputados
          y, debajo, los movimientos de Sumanza para comprobar que no falta ninguno. */}
      <div className="space-y-8 lg:space-y-10">
        <ImputedTable
          id="imputed"
          title="Gastos imputados"
          payments={data.month}
          empty="Sin gastos imputados este mes."
          onOpen={(p) => setEditing({ payment: p, key: Date.now() })}
        />
        <ImputedTable
          id="others"
          title="Otros gastos (Ricardo y Andrea)"
          payments={data.others}
          empty="Sin otros gastos este mes."
          onOpen={(p) => setEditing({ payment: p, key: Date.now() })}
        />
        <ExpenseList
          rows={rows}
          live={live}
          describe={describe}
          balance={balance}
          onOpen={(p) => setEditing({ payment: p, key: Date.now() })}
          onAdd={setAdding}
        />
      </div>

      {adding && <AddMissingDialog movement={adding} onClose={() => setAdding(null)} />}

      {editing && (
        <EditDialog
          key={editing.key}
          payment={editing.payment}
          today={today}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

/**
 * Tabla principal (Ricardo, 14/12/2026): los gastos imputados en la app este mes,
 * con Fecha, Importe, Descripción, Pagado por y si está pendiente de abonar a Casa.
 * Pulsar una fila abre el gasto para cambiarlo.
 */
function ImputedTable({
  id,
  title,
  payments,
  empty,
  onOpen,
}: {
  id: string;
  title: string;
  payments: Payment[];
  empty: string;
  onOpen: (p: Payment) => void;
}) {
  const [onlyPending, setOnlyPending] = useState(false);
  const sorted = [...payments].sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
  const shown = onlyPending ? sorted.filter((p) => p.pending) : sorted;
  const total = (list: Payment[]) => Math.round(list.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  const pending = sorted.filter((p) => p.pending);
  const head = "border-b px-2 py-3 text-left whitespace-nowrap sm:px-3";
  const cell = "border-b px-2 py-2.5 sm:px-3";

  return (
    <section aria-labelledby={`${id}-title`} data-table={id} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="text-base font-bold lg:text-[17px]">
          {title}
        </h2>
        <Chip active={onlyPending} onClick={() => setOnlyPending((v) => !v)} className="rounded-xl">
          Solo pendientes
        </Chip>
      </div>
      <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
        {sorted.length === 1 ? "1 gasto" : `${sorted.length} gastos`} · {formatAmount(total(sorted))}
        {pending.length > 0 && ` · pendiente de abonar ${formatAmount(total(pending))}`}
      </p>
      {shown.length === 0 ? (
        <p className="fc-float p-4 text-sm text-muted-foreground">
          {sorted.length ? "Ningún gasto pendiente este mes." : empty}
        </p>
      ) : (
        <div className="overflow-x-auto fc-float">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                <th scope="col" className={head}>Fecha</th>
                <th scope="col" className={cn(head, "text-right")}>Importe</th>
                <th scope="col" className={head}>Descripción</th>
                <th scope="col" className={head}>
                  <span className="sm:hidden">Paga</span>
                  <span className="hidden sm:inline">Pagado por</span>
                </th>
                <th scope="col" className={cn(head, "text-center")}>
                  <span className="sm:hidden">Pend.</span>
                  <span className="hidden sm:inline">Pendiente</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => {
                return (
                  <tr key={p.id} onClick={() => onOpen(p)} className="cursor-pointer align-top hover:bg-accent">
                    <td className={cn(cell, "whitespace-nowrap tabular-nums")}>
                      <span className="sm:hidden">{dmy(p.date).slice(0, 5)}</span>
                      <span className="hidden sm:inline">{dmy(p.date)}</span>
                    </td>
                    <td className={cn(cell, "text-right font-bold whitespace-nowrap tabular-nums")}>{formatAmount(p.amount)}</td>
                    <td className={cn(cell, "w-full max-w-0")}>
                      <button
                        type="button"
                        onClick={(e) => (e.stopPropagation(), onOpen(p))}
                        title={p.description || undefined}
                        className="block max-w-full truncate text-left font-semibold hover:underline"
                      >
                        {p.description || "Sin descripción"}
                      </button>
                    </td>
                    <td className={cn(cell, "whitespace-nowrap")}>{OWNER_LABEL[amexPayer(p)]}</td>
                    <td className={cn(cell, "text-center whitespace-nowrap")}>
                      {p.pending ? (
                        <span className="text-[11px] font-bold text-warning">SÍ</span>
                      ) : (
                        <span className="text-[11px] font-bold text-muted-foreground">NO</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
  key === "bookingDate" ? dmy(p.date) : key === "description" ? p.description : key === "amount" ? RAW.format(-p.amount) : key === "holder" ? OWNER_LABEL[amexPayer(p)] : null;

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
        {live.ok ? "Movimientos de la tarjeta" : "Gastos del mes"}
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
                          <Tag row={r} live={live.ok} />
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
                                <Tag row={r} live={live.ok} />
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
      <span>En directo{when ? ` · actualizado el ${when}` : ""}</span>
      {missing > 0 && (
        <span className="font-semibold text-warning">
          · {missing === 1 ? "1 cargo sin apuntar" : `${missing} cargos sin apuntar`}
        </span>
      )}
    </p>
  );
}

/** `live`: la lista viene de Sumanza (si no, todo es «de la app» y no se marca). */
function Tag({ row, live }: { row: LiveRow; live: boolean }) {
  if (row.kind === "missing") return <span className="text-[11px] font-bold text-warning">SIN APUNTAR</span>;
  if (row.kind === "credit") return <span className="text-[11px] font-bold text-positive">ABONO</span>;
  const p = row.payment;
  if (p.pending) return <span className="text-[11px] font-bold text-warning">PENDIENTE</span>;
  if (p.purchaseId) return <span className="text-[11px] font-bold text-brand">SUPERMERCADO</span>;
  if (row.kind === "app" && live) return <span className="text-[11px] font-bold text-muted-foreground">SOLO EN LA APP</span>;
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
          <DialogDescription>Está en la tarjeta pero no en la app.</DialogDescription>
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
          Se añade pagado por {movement.holder ? `${OWNER_LABEL[movement.holder]}, pendiente de abonar` : "Casa"}, con concepto si hay gastos parecidos. Si ya lo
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

function EditDialog({ payment, today, onClose }: { payment: Payment | null; today: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{payment ? "Editar gasto" : "Nuevo gasto"}</DialogTitle>
          <DialogDescription>
            {payment?.purchaseId ? "Compra de Supermercado pagada con Amex." : "No suma en ningún Balance."}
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
          <SimpleExpenseForm payment={payment} today={today} idPrefix="dlg" onDone={onClose} onCancel={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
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

"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { parseAmount } from "@/components/balances/balance-editor";
import { OWNER_LABEL, type Owner } from "@/lib/balance";
import { amexPayer, type Payment } from "@/lib/calc/pagos";
import { deletePaymentAction, saveSimpleExpenseAction } from "@/app/(app)/balances/payments-actions";
import { cn } from "@/lib/utils";

type Kind = "amex" | "otros";

const PAYERS: Record<Kind, Owner[]> = { amex: ["casa", "ricardo", "andrea"], otros: ["ricardo", "andrea"] };

/**
 * Formulario sencillo de gasto (Ricardo, 14/12/2026): pestaña Amex u Otros,
 * fecha (hoy), importe, descripción, quién lo ha pagado y si está pendiente de
 * abonar a Casa. No suma en ningún Balance.
 */
export function SimpleExpenseForm({
  payment,
  today,
  defaultKind = "amex",
  idPrefix,
  onDone,
  onCancel,
}: {
  payment: Payment | null;
  today: string;
  defaultKind?: Kind;
  idPrefix: string;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const editing = payment !== null;
  const [kind, setKind] = useState<Kind>(payment ? (payment.wallet === "otros" ? "otros" : "amex") : defaultKind);
  const [date, setDate] = useState(payment?.date ?? today);
  const [amount, setAmount] = useState(payment ? String(payment.amount).replace(".", ",") : "");
  const [description, setDescription] = useState(payment?.description ?? "");
  const [payer, setPayer] = useState<Owner | null>(payment ? amexPayer(payment) : null);
  const [pending, setPending] = useState(payment ? payment.pending : true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, start] = useTransition();

  const payers = PAYERS[kind];
  const validPayer = payer !== null && payers.includes(payer) ? payer : null;
  const parsed = parseAmount(amount);
  const amountValid = parsed !== null && parsed > 0;
  const canPend = validPayer !== null && validPayer !== "casa";
  const canSave = amountValid && description.trim() !== "" && /^\d{4}-\d{2}-\d{2}$/.test(date) && validPayer !== null && !busy;

  const save = () =>
    start(async () => {
      if (parsed === null || validPayer === null) return;
      const res = await saveSimpleExpenseAction(payment?.id ?? null, {
        kind,
        date,
        description,
        amount: parsed,
        payer: validPayer,
        pending: canPend && pending,
      });
      if (!res.ok) return void toast.error(res.error);
      start(() => {
        toast.success(editing ? "Gasto actualizado" : "Gasto guardado");
        onDone();
      });
    });

  const remove = () =>
    start(async () => {
      if (!payment) return;
      const res = await deletePaymentAction(payment.id);
      if (!res.ok) return void toast.error(res.error);
      start(() => {
        toast.success("Gasto borrado");
        onDone();
      });
    });

  const label = "text-xs font-semibold text-muted-foreground";

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave) save();
      }}
    >
      <div role="tablist" aria-label="Tipo de gasto" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(["amex", "otros"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              "h-10 rounded-lg text-sm font-semibold transition-colors",
              kind === k ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {k === "amex" ? "Amex" : "Otros"}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${idPrefix}-date`} className={label}>
          Fecha
        </label>
        <Input id={`${idPrefix}-date`} type="date" value={date} max="2100-12-31" onChange={(e) => setDate(e.target.value)} className="h-11" />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${idPrefix}-amount`} className={label}>
          Importe
        </label>
        <Input
          id={`${idPrefix}-amount`}
          inputMode="decimal"
          placeholder="0,00 €"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-invalid={amount !== "" && !amountValid}
          className="h-12 text-lg font-semibold tabular-nums"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${idPrefix}-desc`} className={label}>
          Descripción
        </label>
        <Input
          id={`${idPrefix}-desc`}
          placeholder="Ej.: Zara, cena, peaje…"
          value={description}
          maxLength={120}
          onChange={(e) => setDescription(e.target.value)}
          className="h-11"
        />
      </div>

      <fieldset className="space-y-1.5">
        <legend className={label}>Pagado por</legend>
        <div className="flex flex-wrap gap-2">
          {payers.map((o) => (
            <Chip key={o} active={validPayer === o} className="min-w-24" onClick={() => setPayer(o)}>
              {OWNER_LABEL[o]}
            </Chip>
          ))}
        </div>
      </fieldset>

      {canPend && (
        <label className="flex min-h-12 items-center gap-3 rounded-xl border px-3 text-sm font-medium">
          <input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} className="size-5 accent-brand" />
          Pendiente de abonar a Casa
        </label>
      )}

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        {editing &&
          (confirmDelete ? (
            <Button type="button" variant="destructive" disabled={busy} onClick={remove} className="h-11 sm:mr-auto">
              Sí, borrar el gasto
            </Button>
          ) : (
            <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirmDelete(true)} className="h-11 sm:mr-auto">
              Borrar
            </Button>
          ))}
        {onCancel && (
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel} className="h-11">
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={!canSave} className="h-11">
          {busy ? "Guardando…" : "Guardar gasto"}
        </Button>
      </div>
    </form>
  );
}

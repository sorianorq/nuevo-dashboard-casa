"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { parseAmount } from "@/components/balances/balance-editor";
import { isPerson, OWNER_LABEL, OWNERS, type Owner, type Person } from "@/lib/balance";
import {
  amexPayer,
  balanceOf,
  conceptLabel,
  isOthersName,
  OTHERS_NAME,
  PAYMENT_METHOD_KIND_LABEL,
  PAYMENT_METHOD_KINDS,
  type PagosConcept,
  type Payment,
  type PaymentMethod,
  type PaymentMethodKind,
} from "@/lib/calc/pagos";
import { buildSuggester, type HistoryRow } from "@/lib/import/suggest";
import {
  deletePaymentAction,
  newPaymentMethodAction,
  savePaymentAction,
} from "@/app/(app)/balances/payments-actions";

export type PaymentFormProps = {
  /** Medios de pago de los dos (para los gastos sin Amex). */
  methods: PaymentMethod[];
  /** null = gasto nuevo. */
  payment: Payment | null;
  concepts: PagosConcept[];
  history: HistoryRow[];
  /** Balance de un gasto nuevo: el de la pantalla. */
  defaultOwner?: Owner;
  /** Gasto nuevo con la casilla Amex ya marcada (pantalla Amex). */
  defaultAmex?: boolean;
  today: string;
  /** Tras guardar o borrar. */
  onDone: () => void;
  onCancel?: () => void;
  /** Prefijo de ids (puede haber dos formularios en la página). */
  idPrefix: string;
};

const toInput = (v: number) =>
  v.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  });

/**
 * Formulario de gasto: importe, fecha, descripción, concepto (sugerido por
 * gastos parecidos; si no, «Otros gastos») y comentario.
 *  - Sin Amex: Balance y medio de pago; el importe suma en ese Balance.
 *  - Con Amex: quién lo paga (Casa, Ricardo o Andrea) y, si es una persona,
 *    «Pendiente de abonar». No suma en ningún Balance (registro de la Amex) y
 *    el concepto puede ser de cualquier Balance.
 */
export function PaymentForm(props: PaymentFormProps) {
  const { payment, concepts, history, today, onDone, onCancel, idPrefix } = props;
  const editing = payment !== null;
  const suggest = useMemo(() => buildSuggester(history), [history]);
  const byId = useMemo(
    () => new Map(concepts.map((c) => [c.id, c])),
    [concepts],
  );

  const othersOf = (owner: Owner) =>
    concepts.find(
      (c) => c.owner === owner && !c.archived && isOthersName(c.name),
    )?.id ?? null;

  const initialConcept = payment?.conceptId ? byId.get(payment.conceptId) : undefined;
  const initialOwner: Owner = payment
    ? payment.wallet === "amex"
      ? amexPayer(payment)
      : balanceOf(payment, initialConcept ? { [initialConcept.id]: initialConcept } : {})
    : (props.defaultOwner ?? "casa");

  const [amount, setAmount] = useState(payment ? toInput(payment.amount) : "");
  const [date, setDate] = useState(payment?.date ?? today);
  const [description, setDescription] = useState(payment?.description ?? "");
  const [owner, setOwner] = useState<Owner>(initialOwner);
  const [conceptId, setConceptId] = useState<string | null>(
    initialConcept ? initialConcept.id : othersOf(initialOwner),
  );
  const [suggested, setSuggested] = useState(false);
  const [conceptTouched, setConceptTouched] = useState(Boolean(initialConcept));
  const [comment, setComment] = useState(payment?.comment ?? "");
  const [amex, setAmex] = useState(payment ? payment.wallet === "amex" : props.defaultAmex === true);
  // Amex: pendiente de abonar a Casa (por defecto, si lo paga una persona).
  const [pending, setPending] = useState(payment ? payment.pending : initialOwner !== "casa");
  const [pendingTouched, setPendingTouched] = useState(editing);
  // Gasto de la Amex sin concepto: ponerlo también a los demás de ese comercio.
  const canSpread = payment !== null && payment.wallet === "amex" && payment.conceptId === null;
  const [spread, setSpread] = useState(false);
  const [methods, setMethods] = useState<PaymentMethod[]>(props.methods);
  const activeMethods = methods.filter(
    (m) => !m.archived || m.id === payment?.paymentMethodId,
  );
  const [methodId, setMethodId] = useState<string | null>(
    payment?.paymentMethodId ?? null,
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, start] = useTransition();

  /** Dueño del medio de pago: en el Balance de una persona, los suyos primero. */
  const sortedMethods = isPerson(owner) ? [...activeMethods].sort((a, b) => Number(b.owner === owner) - Number(a.owner === owner)) : activeMethods;
  const currentMethod = methodId ?? sortedMethods[0]?.id ?? null;

  /**
   * Recoloca Balance (o quién paga) y concepto tras cambiar la descripción, el
   * Balance o la casilla Amex. Con Amex, el concepto sugerido puede ser de
   * otro Balance y no cambia quién paga.
   */
  const settle = (next: { description: string; owner: Owner; ownerChosen: boolean; amex?: boolean }) => {
    const isAmex = next.amex ?? amex;
    let o = next.owner;
    if (!conceptTouched) {
      const s = next.description.trim() ? suggest(next.description) : null;
      const sc = s ? byId.get(s.conceptId) : undefined;
      const fits = sc && !sc.archived;
      if (fits && (isAmex || !next.ownerChosen || sc.owner === o)) {
        if (!isAmex) o = sc.owner;
        setConceptId(sc.id);
        setSuggested(true);
      } else {
        setConceptId(othersOf(o));
        setSuggested(false);
      }
    } else if (!isAmex && conceptId && byId.get(conceptId)?.owner !== o) {
      setConceptId(othersOf(o));
      setConceptTouched(false);
      setSuggested(false);
    }
    setOwner(o);
    if (!pendingTouched) setPending(o !== "casa");
  };

  const parsed = parseAmount(amount);
  const amountValid = parsed !== null && !Number.isNaN(parsed) && parsed > 0;
  // Con Amex, también el concepto elegido si es de otro Balance (se ve «Casa › Amazon»).
  const options = concepts.filter(
    (c) =>
      (c.owner === owner || (amex && c.id === conceptId)) &&
      (!c.archived || c.id === payment?.conceptId),
  );
  const hasOthers = options.some((c) => c.owner === owner && isOthersName(c.name));
  // Sin «Otros gastos» en el Balance: se crea al guardar (conceptId null).
  const canCreateOthers = !hasOthers;
  const conceptOk =
    conceptId !== null
      ? options.some((c) => c.id === conceptId)
      : canCreateOthers;
  const methodOk =
    amex || activeMethods.some((m) => m.id === currentMethod);
  const canSave =
    amountValid &&
    description.trim() !== "" &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    conceptOk &&
    methodOk &&
    !busy;

  const save = () =>
    start(async () => {
      if (parsed === null) return;
      const res = await savePaymentAction(payment?.id ?? null, {
        date,
        description,
        amount: parsed,
        amex,
        owner,
        pending: amex && owner !== "casa" && pending,
        conceptId,
        paymentMethodId: amex ? null : currentMethod,
        comment,
      }, canSpread && spread && amex);
      if (!res.ok) return void toast.error(res.error);
      start(() => {
        toast.success(
          res.others > 0
            ? `Concepto puesto también a ${res.others} ${res.others === 1 ? "gasto" : "gastos"} de ese comercio`
            : editing
              ? "Gasto actualizado"
              : "Gasto guardado",
        );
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
      <div className="grid grid-cols-2 gap-3">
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
            className="h-11 tabular-nums"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-date`} className={label}>
            Fecha
          </label>
          <Input
            id={`${idPrefix}-date`}
            type="date"
            value={date}
            max="2100-12-31"
            onChange={(e) => setDate(e.target.value)}
            className="h-11"
          />
        </div>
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
          onChange={(e) => {
            setDescription(e.target.value);
            settle({ description: e.target.value, owner, ownerChosen: false });
          }}
          className="h-11"
        />
      </div>

      <fieldset className="space-y-1.5">
        <legend className={label}>{amex ? "Lo paga" : "Balance"}</legend>
        <div className="flex flex-wrap gap-2">
          {OWNERS.map((o) => (
            <Chip
              key={o}
              active={owner === o}
              className="min-w-24"
              onClick={() => {
                if (o === owner) return;
                settle({ description, owner: o, ownerChosen: true });
              }}
            >
              {OWNER_LABEL[o]}
            </Chip>
          ))}
        </div>
      </fieldset>

      <PaymentMeans
        amex={amex}
        onAmex={(v) => {
          setAmex(v);
          settle({ description, owner, ownerChosen: true, amex: v });
        }}
        pendingSlot={
          owner !== "casa" && (
            <label className="flex min-h-11 items-center gap-3 px-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={pending}
                onChange={(e) => {
                  setPending(e.target.checked);
                  setPendingTouched(true);
                }}
                className="size-5 accent-brand"
              />
              Pendiente de abonar a Casa
            </label>
          )
        }
        methods={sortedMethods}
        methodId={currentMethod}
        onMethod={setMethodId}
        onCreated={(m) => {
          setMethods((prev) => [...prev, m]);
          setMethodId(m.id);
        }}
        idPrefix={idPrefix}
        person={isPerson(owner) ? owner : "ricardo"}
      />

      <fieldset className="space-y-1.5">
        <legend className={label}>
          Concepto{" "}
          {suggested && conceptId && (
            <span className="font-medium text-brand">
              · sugerido por gastos parecidos
            </span>
          )}
        </legend>
          <div className="flex flex-wrap gap-2">
            {options.map((c) => (
              <Chip
                key={c.id}
                active={conceptId === c.id}
                onClick={() => {
                  setConceptId(c.id);
                  setConceptTouched(true);
                  setSuggested(false);
                }}
              >
                {amex ? conceptLabel(c, owner) : c.name}
                {c.archived && " (archivado)"}
              </Chip>
            ))}
            {canCreateOthers && (
              <Chip
                active={conceptId === null}
                onClick={() => {
                  setConceptId(null);
                  setConceptTouched(true);
                  setSuggested(false);
                }}
              >
                {OTHERS_NAME}
              </Chip>
            )}
          </div>
        {canCreateOthers && conceptId === null && (
          <p className="text-xs text-muted-foreground">
            {OWNER_LABEL[owner]} aún no tiene «{OTHERS_NAME}»: se creará al
            guardar.
          </p>
        )}
      </fieldset>

      {canSpread && amex && (
        <label className="flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 text-sm font-medium">
          <input type="checkbox" checked={spread} onChange={(e) => setSpread(e.target.checked)} className="size-5 shrink-0 accent-brand" />
          Poner este concepto a todos los gastos de este comercio que no tienen ninguno
        </label>
      )}

      <div className="space-y-1.5">
        <label htmlFor={`${idPrefix}-comment`} className={label}>
          Comentario (opcional)
        </label>
        <Input
          id={`${idPrefix}-comment`}
          placeholder="Añade una nota"
          value={comment}
          maxLength={500}
          onChange={(e) => setComment(e.target.value)}
          className="h-11"
        />
      </div>

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        {editing &&
          (confirmDelete ? (
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={remove}
              className="h-11 sm:mr-auto"
            >
              Sí, borrar el gasto
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
              className="h-11 sm:mr-auto"
            >
              Borrar
            </Button>
          ))}
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onCancel}
            className="h-11"
          >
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

/** Casilla Amex (con «Pendiente») o, sin ella, medio de pago (con «+ Nuevo», que se crea para `person`). */
function PaymentMeans({
  pendingSlot,
  amex,
  onAmex,
  methods,
  methodId,
  onMethod,
  onCreated,
  idPrefix,
  person,
}: {
  person: Person;
  /** Casilla «Pendiente de abonar»: bajo la casilla Amex cuando está marcada. */
  pendingSlot: React.ReactNode;
  amex: boolean;
  onAmex: (v: boolean) => void;
  methods: PaymentMethod[];
  methodId: string | null;
  onMethod: (id: string) => void;
  onCreated: (m: PaymentMethod) => void;
  idPrefix: string;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<PaymentMethodKind>("tarjeta");
  const [busy, start] = useTransition();
  const label = "text-xs font-semibold text-muted-foreground";

  const create = () =>
    start(async () => {
      const res = await newPaymentMethodAction(name, kind, person);
      if (!res.ok) return void toast.error(res.error);
      start(() => {
        toast.success(`Medio de pago «${res.method.name}» añadido`);
        onCreated(res.method);
        setAdding(false);
        setName("");
      });
    });

  return (
    <div className="space-y-3">
      <label className="flex min-h-12 items-center gap-3 rounded-xl border bg-brand-soft px-3 text-sm font-semibold">
        <input
          type="checkbox"
          checked={amex}
          onChange={(e) => onAmex(e.target.checked)}
          className="size-5 accent-brand"
        />
        <span>
          Amex
          <span className="block text-xs font-normal text-muted-foreground">
            Márcala si se pagó con la American Express. No suma en ningún Balance.
          </span>
        </span>
      </label>
      {amex && pendingSlot}
      {!amex && (
        <fieldset className="space-y-1.5">
          <legend className={label}>Medio de pago</legend>
          <div className="flex flex-wrap gap-2">
            {methods.map((m) => (
              <Chip
                key={m.id}
                active={methodId === m.id}
                onClick={() => onMethod(m.id)}
              >
                {m.name} · {OWNER_LABEL[m.owner]}
                {m.archived && " (archivado)"}
              </Chip>
            ))}
            <Chip active={adding} onClick={() => setAdding((v) => !v)}>
              + Nuevo
            </Chip>
          </div>
          {methods.length === 0 && !adding && (
            <p className="text-xs text-warning">
              Añade un medio de pago para poder guardar.
            </p>
          )}
          {adding && (
            <div className="space-y-2 rounded-xl border p-3">
              <label htmlFor={`${idPrefix}-method`} className={label}>
                Nombre del medio de pago
              </label>
              <Input
                id={`${idPrefix}-method`}
                placeholder="Ej.: Bankinter, Revolut…"
                value={name}
                maxLength={40}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (name.trim() && !busy) create();
                  }
                }}
                className="h-11"
              />
              <div className="flex flex-wrap items-center gap-2">
                {PAYMENT_METHOD_KINDS.map((k) => (
                  <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
                    {PAYMENT_METHOD_KIND_LABEL[k]}
                  </Chip>
                ))}
                <Button
                  type="button"
                  disabled={!name.trim() || busy}
                  onClick={create}
                  className="ml-auto h-11"
                >
                  {busy ? "Añadiendo…" : "Añadir"}
                </Button>
              </div>
            </div>
          )}
        </fieldset>
      )}
    </div>
  );
}

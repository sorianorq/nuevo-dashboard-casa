"use client";

import { useState, useTransition } from "react";
import { Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SectionIcon } from "@/components/resumen/stat-card";
import { assignAmexMerchantAction } from "@/app/(app)/movimientos/pagos-actions";
import type { AmexMerchant } from "@/lib/data/pagos";
import type { ConceptOption } from "@/lib/labels";
import { formatAmount, formatDate } from "@/lib/format";

/** Comercios que se enseñan de entrada; el resto, con «Ver más». */
const FIRST = 12;

/**
 * Pestaña Amex: gastos sin concepto agrupados por comercio, de más a menos
 * repetidos, para poner un concepto de Gastos de Casa a todos los de un comercio de una
 * vez (decisión de Ricardo, 04/12/2026). Con 2 o más gastos con el mismo
 * concepto, los siguientes de ese comercio entran ya con concepto
 * (amexAutoConcept).
 */
export function AmexMerchants({
  merchants,
  expenses,
  concepts,
}: {
  merchants: AmexMerchant[];
  /** Total de gastos sin concepto (de todos los comercios). */
  expenses: number;
  concepts: ConceptOption[];
}) {
  const [all, setAll] = useState(false);
  if (!merchants.length) return null;
  const shown = all ? merchants : merchants.slice(0, FIRST);

  return (
    <section className="fc-float mt-4 p-4 lg:mt-6 lg:p-5" aria-labelledby="merchants-title">
      <h2 id="merchants-title" className="flex items-center gap-2 text-base font-bold">
        <SectionIcon icon={Store} tone="var(--series-expense)" />
        Sin concepto, por comercio
      </h2>
      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
        {expenses.toLocaleString("es-ES")} gastos sin concepto en {merchants.length.toLocaleString("es-ES")} comercios. Pon el concepto a todos los
        de un comercio de una vez; los próximos de ese comercio entrarán ya con concepto.
      </p>
      <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
        {shown.map((m) => (
          <MerchantRow key={m.key} merchant={m} concepts={concepts} />
        ))}
      </ul>
      {merchants.length > FIRST && (
        <Button variant="ghost" size="sm" className="mt-2 h-10 rounded-lg" onClick={() => setAll((v) => !v)}>
          {all ? "Ver menos" : `Ver los ${merchants.length - FIRST} comercios restantes`}
        </Button>
      )}
    </section>
  );
}

function MerchantRow({ merchant: m, concepts }: { merchant: AmexMerchant; concepts: ConceptOption[] }) {
  const [conceptId, setConceptId] = useState("");
  const [busy, start] = useTransition();
  const apply = () =>
    start(async () => {
      const res = await assignAmexMerchantAction(m.key, conceptId);
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.count === 1 ? "Concepto puesto a 1 gasto" : `Concepto puesto a ${res.count} gastos`);
    });
  const id = `merchant-${m.key.replace(/[^a-z0-9]/gi, "-")}`;

  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-xl bg-track px-3 py-2.5">
      <div className="flex min-w-0 items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-sm font-semibold" title={m.label}>
          {m.label || "Sin descripción"}
        </p>
        <p className="shrink-0 text-sm font-bold tabular-nums">{formatAmount(m.total)}</p>
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">
        {m.count === 1 ? "1 gasto" : `${m.count} gastos`} · último {formatDate(m.lastDate)}
      </p>
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Concepto para {m.label}
        </label>
        <select
          id={id}
          value={conceptId}
          onChange={(e) => setConceptId(e.target.value)}
          className="h-10 min-w-0 flex-1 rounded-lg border bg-surface px-2.5 text-sm text-foreground"
        >
          <option value="">Elige concepto…</option>
          {/* Un gasto de la Amex solo puede ir a un concepto de Gastos. */}
          {concepts
            .filter((c) => c.section === "gastos")
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.parentName ? `${c.parentName} › ${c.name}` : c.name}
              </option>
            ))}
        </select>
        <Button size="sm" className="h-10 shrink-0 rounded-lg" disabled={!conceptId || busy} onClick={apply}>
          {busy ? "Poniendo…" : m.count === 1 ? "Poner" : `Poner a los ${m.count}`}
        </Button>
      </div>
    </li>
  );
}

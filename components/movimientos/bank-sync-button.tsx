"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { OWNER_LABEL, type Owner } from "@/lib/balance";
import { formatDate, formatSignedAmount } from "@/lib/format";
import { applyProposals, syncAllBanks, type ProposalRow } from "@/app/(app)/balances/movements-actions";

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/**
 * «Traer del banco»: importa de una vez los movimientos nuevos de las
 * cuentas del Balance conectadas con Enable Banking. Si la app ha
 * aprendido el concepto de alguno sin concepto, lo propone y solo asigna los
 * que se confirmen.
 */
export function BankSyncButton({ owner }: { owner: Owner }) {
  const [pending, start] = useTransition();
  const [proposals, setProposals] = useState<ProposalRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [applying, startApply] = useTransition();

  const sync = () =>
    start(async () => {
      const res = await syncAllBanks(owner);
      if (!res.ok) return void toast.error(res.error);

      const inserted = res.accounts.reduce((s, a) => s + a.inserted, 0);
      const failed = res.accounts.filter((a) => a.error);
      const lines = res.accounts
        .filter((a) => !a.error)
        .map((a) => `${a.name}: ${a.inserted === 0 ? "nada nuevo" : plural(a.inserted, "nuevo", "nuevos")}`);

      if (failed.length === res.accounts.length) {
        toast.error("No se pudo traer nada del banco", {
          description: failed.map((a) => `${a.name}: ${a.error}`).join("\n"),
          duration: 10000,
        });
      } else {
        const title =
          inserted === 0 ? "Todo al día: no hay movimientos nuevos" : plural(inserted, "movimiento importado", "movimientos importados");
        toast.success(title, { description: lines.join("\n"), duration: 8000 });
        for (const a of failed) toast.error(`${a.name}: ${a.error}`, { duration: 10000 });
      }

      if (res.proposals.length > 0) {
        setProposals(res.proposals);
        setSelected(new Set(res.proposals.map((p) => p.id)));
      }
    });

  const close = () => {
    if (applying) return;
    setProposals([]);
    setSelected(new Set());
  };

  const confirm = () =>
    startApply(async () => {
      const items = proposals
        .filter((p) => selected.has(p.id))
        .map((p) => ({ tab: p.tab, id: p.id, conceptId: p.conceptId, date: p.date }));
      const res = await applyProposals(items);
      if (!res.ok) return void toast.error(res.error);
      toast.success(plural(res.updated, "concepto asignado", "conceptos asignados"), {
        description:
          res.manual > 0
            ? `${plural(res.manual, "cae", "caen")} en meses con importe escrito a mano en Balances; se mantiene lo escrito.`
            : undefined,
        duration: 8000,
      });
      setProposals([]);
      setSelected(new Set());
    });

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const all = proposals.length > 0 && selected.size === proposals.length;
  const multiBalance = new Set(proposals.map((p) => p.tab)).size > 1;

  return (
    <>
      <Button className="h-11 rounded-xl px-4" disabled={pending} onClick={sync}>
        <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden />
        {pending ? "Consultando el banco…" : "Traer del banco"}
      </Button>

      <Dialog open={proposals.length > 0} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {proposals.length === 1 ? "1 concepto aprendido para revisar" : `${proposals.length} conceptos aprendidos para revisar`}
            </DialogTitle>
            <DialogDescription>
              Movimientos sin concepto con la misma descripción (sin contar los números) que otros que ya tienen concepto. Desmarca
              los que no quieras asignar.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
            <span>
              {selected.size} de {proposals.length} marcados
            </span>
            <button
              type="button"
              className="min-h-11 font-semibold text-brand hover:underline"
              onClick={() => setSelected(all ? new Set() : new Set(proposals.map((p) => p.id)))}
            >
              {all ? "Quitar todos" : "Marcar todos"}
            </button>
          </div>
          <ul className="max-h-[55vh] divide-y overflow-y-auto rounded-xl border text-sm">
            {proposals.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-accent/60">
                  <input
                    type="checkbox"
                    checked={selected.has(p.id)}
                    onChange={(e) => toggle(p.id, e.target.checked)}
                    className="mt-0.5 size-5 shrink-0 accent-brand"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs leading-snug font-semibold break-words">{p.description}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {formatDate(p.date)}
                      {multiBalance && ` · ${OWNER_LABEL[p.balance as Owner] ?? p.balance}`} →{" "}
                      <span className="font-semibold text-foreground">{p.conceptName}</span>
                    </span>
                  </span>
                  <span className="amount shrink-0 text-sm font-semibold tabular-nums">{formatSignedAmount(p.amount)}</span>
                </label>
              </li>
            ))}
          </ul>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={applying} onClick={close}>
              Ahora no
            </Button>
            <Button disabled={applying || selected.size === 0} onClick={confirm}>
              {applying ? "Asignando…" : `Asignar ${selected.size}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

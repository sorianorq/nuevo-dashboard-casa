"use client";

import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { syncAllBanks } from "@/app/(app)/movimientos/actions";

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/**
 * «Traer del banco»: importa de una vez los movimientos nuevos de todas las
 * cuentas conectadas con Enable Banking.
 */
export function BankSyncButton() {
  const [pending, start] = useTransition();

  const sync = () =>
    start(async () => {
      const res = await syncAllBanks();
      if (!res.ok) return void toast.error(res.error);

      const inserted = res.accounts.reduce((s, a) => s + a.inserted, 0);
      const withoutConcept = res.accounts.reduce((s, a) => s + a.withoutConcept, 0);
      const conflicts = res.accounts.reduce((s, a) => s + a.manualConflicts, 0);
      const failed = res.accounts.filter((a) => a.error);

      const lines = res.accounts
        .filter((a) => !a.error)
        .map((a) => `${a.name}: ${a.inserted === 0 ? "nada nuevo" : plural(a.inserted, "nuevo", "nuevos")}`);
      if (res.learned > 0) {
        lines.push(`${plural(res.learned, "antiguo sin concepto completado", "antiguos sin concepto completados")} con lo aprendido.`);
      }
      if (withoutConcept > 0) lines.push(`${plural(withoutConcept, "queda", "quedan")} sin concepto: revísalos.`);
      if (conflicts > 0) {
        lines.push(
          `${plural(conflicts, "cae", "caen")} en meses con importe escrito a mano en Balances; se mantiene lo escrito.`,
        );
      }

      if (failed.length === res.accounts.length) {
        toast.error("No se pudo traer nada del banco", {
          description: failed.map((a) => `${a.name}: ${a.error}`).join("\n"),
          duration: 10000,
        });
        return;
      }
      const title = inserted === 0 ? "Todo al día: no hay movimientos nuevos" : `${plural(inserted, "movimiento importado", "movimientos importados")}`;
      toast.success(title, { description: lines.join("\n"), duration: 8000 });
      for (const a of failed) toast.error(`${a.name}: ${a.error}`, { duration: 10000 });
    });

  return (
    <Button className="h-11 rounded-xl px-4" disabled={pending} onClick={sync}>
      <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden />
      {pending ? "Consultando el banco…" : "Traer del banco"}
    </Button>
  );
}

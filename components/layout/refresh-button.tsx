"use client";

import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { refreshEverything } from "@/app/(app)/refresh-actions";
import { cn } from "@/lib/utils";

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** «Actualizar»: trae ya lo nuevo de los bancos y de la Amex y vuelve a leer saldos. */
export function RefreshButton() {
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      try {
        const r = await refreshEverything();
        const news = [
          r.bankNew ? plural(r.bankNew, "movimiento nuevo", "movimientos nuevos") : null,
          r.amexNew ? plural(r.amexNew, "cargo nuevo de la Amex", "cargos nuevos de la Amex") : null,
        ].filter(Boolean);
        if (r.problems.length) toast.error(news.length ? `Actualizado a medias: ${news.join(" · ")}` : "No se pudo actualizar todo", { description: r.problems.join("\n"), duration: 10000 });
        else toast.success(news.length ? news.join(" · ") : "Todo al día");
      } catch {
        toast.error("No se pudo actualizar");
      }
    });
  return (
    <button
      type="button"
      onClick={run}
      disabled={pending}
      aria-label="Actualizar bancos y Amex"
      title="Actualizar bancos y Amex"
      className="grid size-11 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-60"
    >
      <RefreshCw className={cn("size-5", pending && "animate-spin")} aria-hidden />
    </button>
  );
}

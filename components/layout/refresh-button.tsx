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
        const amexOld = r.amexReadAt && Date.now() - new Date(r.amexReadAt).getTime() > 24 * 3600_000;
        if (amexOld)
          toast.warning("La Amex no está al día en Sumanza", {
            description: `Sumanza no la lee desde el ${new Date(r.amexReadAt!).toLocaleString("es-ES", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}. Ábrela en Sumanza para que se actualice.`,
            duration: 10000,
          });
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

import Link from "next/link";
import { CreditCard } from "lucide-react";
import { IconBubble } from "./stat-card";
import { AnimatedNumber } from "./animated-number";

/** Amex en 2 columnas: gastado en el mes | pendiente de traspaso (todas las fechas). */
export function AmexCard({ monthSpent, pending }: { monthSpent: number; pending: number }) {
  return (
    <section className="py-4 first:pt-0 last:pb-0" aria-labelledby="amex-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="amex-title" className="inline-flex items-center gap-2 text-sm font-bold">
          <IconBubble icon={CreditCard} />
          American Express
        </h2>
        <Link href="/movimientos?ver=amex" className="inline-flex min-h-11 items-center text-xs font-semibold text-brand hover:underline">
          Ver
        </Link>
      </div>
      <dl className="mt-1 grid grid-cols-2 divide-x">
        <div className="pr-3">
          <dt className="text-xs text-muted-foreground">Gastado en el mes</dt>
          <dd className="mt-1 text-[18px] font-extrabold tabular-nums"><AnimatedNumber value={monthSpent} kind="amount" /></dd>
        </div>
        <div className="pl-3">
          <dt className="text-xs text-muted-foreground">Pendiente de traspaso</dt>
          <dd className="mt-1 text-[18px] font-extrabold tabular-nums"><AnimatedNumber value={pending} kind="amount" /></dd>
        </div>
      </dl>
    </section>
  );
}

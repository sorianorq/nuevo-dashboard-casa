import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Páginas a mostrar: todas si son pocas; si no, 1 … actual±1 … última. */
function pageList(page: number, pages: number): (number | "…")[] {
  if (pages <= 5) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  for (const p of sorted) {
    const prev = out[out.length - 1];
    if (typeof prev === "number" && p - prev > 1) out.push("…");
    out.push(p);
  }
  return out;
}

/** Números de página (1, 2, 3…) con anterior y siguiente. Conserva el resto de parámetros. */
export function Pagination({
  page,
  pages,
  pathname,
  params,
}: {
  page: number;
  pages: number;
  pathname: string;
  params: Record<string, string>;
}) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const qs = new URLSearchParams(params);
    if (p > 1) qs.set("pagina", String(p));
    const s = qs.toString();
    return s ? `${pathname}?${s}` : pathname;
  };
  const cell = "h-11 min-w-11 rounded-xl px-2 tabular-nums";

  return (
    <nav aria-label="Páginas" className="mt-5 flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
      {page > 1 ? (
        <Link href={href(page - 1)} aria-label="Página anterior" className={cn(buttonVariants({ variant: "outline" }), cell)}>
          <ChevronLeft aria-hidden />
        </Link>
      ) : (
        <span aria-hidden className={cn(buttonVariants({ variant: "outline" }), cell, "pointer-events-none opacity-40")}>
          <ChevronLeft />
        </span>
      )}
      {pageList(page, pages).map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} aria-hidden className="px-0.5 text-sm text-muted-foreground">
            …
          </span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            aria-label={`Página ${p}`}
            aria-current={p === page ? "page" : undefined}
            className={cn(buttonVariants({ variant: p === page ? "default" : "outline" }), cell)}
          >
            {p}
          </Link>
        ),
      )}
      {page < pages ? (
        <Link href={href(page + 1)} aria-label="Página siguiente" className={cn(buttonVariants({ variant: "outline" }), cell)}>
          <ChevronRight aria-hidden />
        </Link>
      ) : (
        <span aria-hidden className={cn(buttonVariants({ variant: "outline" }), cell, "pointer-events-none opacity-40")}>
          <ChevronRight />
        </span>
      )}
    </nav>
  );
}

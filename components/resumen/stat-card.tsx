import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedIcon } from "@/components/ui/animated-icon";

/**
 * Grupo de cifras en una sola tarjeta (estilo del Resumen): celdas separadas
 * por una línea fina. 2 columnas en móvil y 4 desde `lg`.
 */
export function StatGroup({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-card bg-border lg:grid-cols-4", className)}>
      {children}
    </div>
  );
}

/**
 * Cifra: icono en burbuja (en el color de la serie) con su etiqueta, valor
 * grande, minigráfica opcional, línea de variación y nota pequeña. Va dentro
 * de un StatGroup.
 */
export function StatCard({
  label,
  value,
  valueClassName,
  footer,
  note,
  spark,
  icon,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  valueClassName?: string;
  footer?: React.ReactNode;
  /** Línea pequeña al pie (p. ej. «Acumulado 2026: …»). */
  note?: React.ReactNode;
  /** Minigráfica de 12 meses bajo la cifra. */
  spark?: React.ReactNode;
  icon?: LucideIcon;
  /** Color CSS de la serie (var(--series-…)) para el icono. */
  tone?: string;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-1 bg-surface p-4 lg:px-5 lg:py-4">
      <h2 className="flex items-center gap-2.5 text-[13px] font-semibold text-muted-foreground">
        {icon && <IconBubble icon={icon} tone={tone} />}
        <span className="line-clamp-2 min-w-0 leading-tight lg:line-clamp-1">{label}</span>
      </h2>
      <p className={cn("mt-1 truncate text-[20px] leading-tight font-extrabold tracking-tight tabular-nums lg:text-[22px]", valueClassName)}>
        {value}
      </p>
      {spark && <div className="pt-1">{spark}</div>}
      {footer && <div className="min-h-4">{footer}</div>}
      {note && <p className="text-xs leading-snug text-muted-foreground tabular-nums lg:truncate">{note}</p>}
    </section>
  );
}

/** Icono de cabecera de sección, en burbuja pequeña (--track), como en el Resumen. */
export function SectionIcon({ icon: Icon, tone }: { icon: LucideIcon; tone?: string }) {
  return (
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-track text-foreground">
      <AnimatedIcon name={Icon.displayName} className="size-4" style={tone && tone !== "var(--accent)" ? { color: tone } : undefined}>
        <Icon className="size-4" strokeWidth={2.2} style={tone && tone !== "var(--accent)" ? { color: tone } : undefined} />
      </AnimatedIcon>
    </span>
  );
}

/** Icono dentro de una burbuja suave (--track): cabeceras y cifras del Resumen. */
export function IconBubble({ icon: Icon, tone, className }: { icon: LucideIcon; tone?: string; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-xl bg-track text-foreground", className)}>
      <AnimatedIcon name={Icon.displayName} className="size-[18px]" style={tone ? { color: tone } : undefined}>
        <Icon className="size-[18px]" strokeWidth={2.2} style={tone ? { color: tone } : undefined} />
      </AnimatedIcon>
    </span>
  );
}

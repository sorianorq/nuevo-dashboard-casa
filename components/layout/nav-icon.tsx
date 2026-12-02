import {
  ArrowLeftRight,
  BookOpenText,
  LayoutDashboard,
  ShoppingBasket,
  type LucideProps,
} from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import type { NavIconName } from "@/lib/nav";

const ICONS = {
  resumen: LayoutDashboard,
  contabilidad: BookOpenText,
  supermercado: ShoppingBasket,
  movimientos: ArrowLeftRight,
} satisfies Record<NavIconName, unknown>;

/** Icono de una sección del menú, animado al pasar por encima del enlace. */
export function NavIcon({ name, className, ...props }: { name: NavIconName } & LucideProps) {
  const Icon = ICONS[name];
  return (
    <AnimatedIcon name={Icon.displayName} className={className}>
      <Icon aria-hidden className={className} {...props} />
    </AnimatedIcon>
  );
}

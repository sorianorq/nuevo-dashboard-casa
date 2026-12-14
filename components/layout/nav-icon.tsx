import {
  BookOpenText,
  CreditCard,
  ShoppingBasket,
  type LucideProps,
} from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import type { NavIconName } from "@/lib/nav";

const ICONS = {
  balances: BookOpenText,
  amex: CreditCard,
  supermercado: ShoppingBasket,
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

import { ChartNoAxesColumn, ShoppingBasket } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import type { NavIconName } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { AmexLogo } from "./amex-logo";

/**
 * Icono de una sección del menú como los de Ajustes de iOS (Ricardo, 16/12/2026):
 * cuadradito de color con el símbolo en blanco. Balances, barras en verde; Amex,
 * su logo; Supermercado, la cesta en naranja, que se anima al pasar por encima,
 * al tocarla y al entrar en su sección.
 */
const TILE = "grid size-7 shrink-0 place-items-center overflow-hidden rounded-[7px] lg:size-6 lg:rounded-[6px]";

export function NavIcon({ name, active = false }: { name: NavIconName; active?: boolean }) {
  if (name === "amex") {
    return (
      <span aria-hidden className={TILE}>
        <AmexLogo crop className="size-full" />
      </span>
    );
  }
  const [anim, Icon, bg] =
    name === "balances"
      ? (["ChartNoAxesColumn", ChartNoAxesColumn, "bg-nav-balances"] as const)
      : (["ShoppingBasket", ShoppingBasket, "bg-nav-super"] as const);
  return (
    <span aria-hidden className={cn(TILE, bg, "text-primary-foreground")}>
      <AnimatedIcon name={anim} className="size-[62%] [&_svg]:[stroke-width:2.4]" play={active}>
        <Icon className="size-[62%]" strokeWidth={2.4} />
      </AnimatedIcon>
    </span>
  );
}

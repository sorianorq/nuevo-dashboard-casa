import type { CSSProperties } from "react";
import { ChartNoAxesColumn, ShoppingBasket, type LucideProps } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import type { NavIconName } from "@/lib/nav";
import { AmexLogo } from "./amex-logo";

/**
 * Icono de una sección del menú (Ricardo, 16/12/2026): Balances, gráfico de
 * barras; Amex, su logo en pequeño; Supermercado, la cesta, que se anima al pasar
 * por encima, al tocarla y al entrar en su sección. Trazo fino, como en Apple.
 */
export function NavIcon({ name, className, strokeWidth, active = false }: { name: NavIconName; active?: boolean } & LucideProps) {
  if (name === "amex") return <AmexLogo className={className} />;
  const sw = strokeWidth ?? 1.75;
  const [anim, Icon] = name === "balances" ? (["ChartNoAxesColumn", ChartNoAxesColumn] as const) : (["ShoppingBasket", ShoppingBasket] as const);
  return (
    <AnimatedIcon name={anim} className={`${className ?? ""} [&_svg]:[stroke-width:var(--nav-stroke)]`} style={{ "--nav-stroke": sw } as CSSProperties} play={active}>
      <Icon aria-hidden className={className} strokeWidth={sw} />
    </AnimatedIcon>
  );
}

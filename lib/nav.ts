import { OWNER_LABEL, OWNERS, balancePath } from "@/lib/balance";

/** Navegación (especificación, apartado 3): Balances (Casa, Ricardo, Andrea), Amex y Supermercado. */

export type NavIconName = "balances" | "amex" | "supermercado";

export type NavChild = { label: string; href: string };

export type NavSection = {
  id: string;
  label: string;
  icon: NavIconName;
  /** Destino al pulsar la sección (sin hijos). */
  href: string;
  /** Prefijo de ruta para marcarla activa. */
  match: string;
  children?: NavChild[];
};

export const NAV: NavSection[] = [
  {
    id: "balances",
    label: "Balances",
    icon: "balances",
    href: "/balances/casa",
    match: "/balances",
    children: OWNERS.map((o) => ({ label: OWNER_LABEL[o], href: balancePath(o) })),
  },
  { id: "amex", label: "Amex", icon: "amex", href: "/amex", match: "/amex" },
  { id: "supermercado", label: "Supermercado", icon: "supermercado", href: "/supermercado", match: "/supermercado" },
];

export function isActive(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

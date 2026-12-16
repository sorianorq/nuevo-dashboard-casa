"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { ChevronDown, Plus, Settings } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { AssistantHeaderButton } from "@/components/asistente/assistant";
import { cn } from "@/lib/utils";
import { NAV, isActive, type NavSection } from "@/lib/nav";
import { Logo } from "./logo";
import { NavIcon } from "./nav-icon";
import { ThemeToggle } from "./theme-picker";
import { RefreshButton } from "./refresh-button";
import { useQuickAdd } from "./quick-add";

/* Menú como pestañas con subrayado (Ricardo, 16/12/2026): sin cajas; la sección
   activa, con el nombre en seminegrita y una línea azul debajo. */
const LINK =
  "relative flex h-14 min-w-11 items-center justify-center gap-2 px-1 text-sm transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-[2.5px] after:rounded-full lg:h-16";
const LINK_STATE = (active: boolean) =>
  active ? "font-semibold text-foreground after:bg-primary" : "font-normal text-muted-foreground hover:text-foreground after:bg-transparent";

/**
 * Barra superior (sustituye al menú lateral y a la barra inferior; decisión de
 * Ricardo, 02/12/2026). Ordenador: logo, secciones con icono y nombre,
 * asistente, «+» (añadir gasto) y Ajustes. Móvil: las secciones solo con icono y
 * el «+» flotante abajo a la derecha (AddFab).
 */
export function TopBar() {
  const pathname = usePathname();
  const quickAdd = useQuickAdd();

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
      {/* Mismo ancho y margen que el contenido (app-shell): si la página es ancha (hoja del
          Balance, [data-wide]), la barra se ensancha con ella y el logo no se desplaza. */}
      <div className="mx-auto flex h-14 w-full max-w-[1240px] items-center gap-1 px-4 lg:h-16 lg:gap-3 lg:px-8 [body:has([data-wide])_&]:max-w-[1840px]">
        <Link href="/" aria-label="Finanzas Casa · Inicio" className="mr-1 shrink-0 rounded-xl">
          <Logo compact />
        </Link>

        <nav aria-label="Principal" className="min-w-0 flex-1 lg:flex lg:justify-center">
          <ul className="flex w-fit items-center gap-4 lg:gap-7">
            {NAV.map((section) => (
              <li key={section.id}>
                {section.children ? (
                  <SectionMenu section={section} pathname={pathname} />
                ) : (
                  <SectionLink section={section} pathname={pathname} />
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex shrink-0 items-center gap-0.5 lg:gap-2">
          <RefreshButton />
          <ThemeToggle />
          <AssistantHeaderButton />
          <button
            type="button"
            onClick={quickAdd.open}
            aria-label="Añadir gasto"
            title="Añadir gasto"
            className="hidden size-10 place-items-center rounded-full bg-primary text-primary-foreground transition-transform active:scale-95 lg:grid"
          >
            <AnimatedIcon name={Plus.displayName} className="size-5">
              <Plus className="size-5" aria-hidden />
            </AnimatedIcon>
          </button>
          <Link
            href="/ajustes"
            aria-label="Ajustes"
            title="Ajustes"
            aria-current={isActive(pathname, "/ajustes") ? "page" : undefined}
            className={cn(
              "grid size-11 place-items-center rounded-xl text-foreground transition-colors hover:bg-accent",
              isActive(pathname, "/ajustes") && "bg-brand-soft",
            )}
          >
            <Settings className="size-5" aria-hidden />
          </Link>
        </div>
      </div>
    </header>
  );
}

function SectionLink({ section, pathname }: { section: NavSection; pathname: string }) {
  const active = isActive(pathname, section.match);
  return (
    <Link
      href={section.href}
      aria-current={active ? "page" : undefined}
      aria-label={section.label}
      title={section.label}
      className={cn(LINK, LINK_STATE(active))}
    >
      <NavIcon name={section.icon} active={active} />
      <span className="hidden lg:inline">{section.label}</span>
    </Link>
  );
}

/** Sección con submenú (Balances: Casa, Ricardo y Andrea): abre un desplegable. */
function SectionMenu({ section, pathname }: { section: NavSection; pathname: string }) {
  const active = isActive(pathname, section.match);
  return (
    <MenuPrimitive.Root>
      <MenuPrimitive.Trigger
        aria-label={section.label}
        title={section.label}
        className={cn(LINK, LINK_STATE(active), "data-[popup-open]:text-foreground")}
      >
        <NavIcon name={section.icon} active={active} />
        <span className="hidden lg:inline">{section.label}</span>
        <ChevronDown className="size-3.5 opacity-60" aria-hidden />
      </MenuPrimitive.Trigger>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Positioner className="isolate z-50 outline-none" align="start" sideOffset={6}>
          <MenuPrimitive.Popup className="min-w-52 origin-(--transform-origin) rounded-2xl bg-popover p-1.5 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95">
            {section.children!.map((child) => {
              const childActive = isActive(pathname, child.href);
              return (
                <MenuPrimitive.LinkItem
                  key={child.href}
                  closeOnClick
                  render={<Link href={child.href} aria-current={childActive ? "page" : undefined} />}
                  className={cn(
                    "flex min-h-11 items-center rounded-xl px-3 text-sm outline-none data-highlighted:bg-accent",
                    childActive ? "bg-brand-soft font-semibold" : "font-medium text-muted-foreground data-highlighted:text-foreground",
                  )}
                >
                  {child.label}
                </MenuPrimitive.LinkItem>
              );
            })}
          </MenuPrimitive.Popup>
        </MenuPrimitive.Positioner>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  );
}

/** «+» flotante del móvil (abajo a la derecha, a mano del pulgar): alta rápida de gasto. */
export function AddFab() {
  const quickAdd = useQuickAdd();
  return (
    <button
      type="button"
      onClick={quickAdd.open}
      aria-label="Añadir gasto"
      className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform active:scale-95 lg:hidden"
    >
      <AnimatedIcon name={Plus.displayName} className="size-6">
        <Plus className="size-6" aria-hidden />
      </AnimatedIcon>
    </button>
  );
}

"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { THEME_KEY, type ThemePref } from "@/lib/theme";

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "Sistema", icon: Monitor },
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
];

const listeners = new Set<() => void>();

function read(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {
    // Sin almacenamiento (modo privado): vale para esta visita.
  }
  const apply = (window as { __fcApplyTheme?: () => void }).__fcApplyTheme;
  if (apply) apply();
  else document.documentElement.dataset.theme = pref === "dark" ? "dark" : "light";
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Apariencia (Ajustes): Sistema · Claro · Oscuro, en pestañas segmentadas. Se guarda en este navegador. */
export function ThemePicker() {
  const pref = useSyncExternalStore(subscribe, read, () => "system" as ThemePref);
  return (
    <div role="radiogroup" aria-label="Apariencia" className="flex gap-1 rounded-2xl bg-track p-1">
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = pref === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setThemePref(value)}
            className={cn(
              "flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm transition-colors",
              active ? "bg-surface font-semibold text-foreground shadow-sm" : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            <AnimatedIcon name={Icon.displayName} className="size-4">
              <Icon className="size-4 shrink-0" aria-hidden />
            </AnimatedIcon>
            {label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Botón de la barra superior: cambia entre claro y oscuro (guarda la elección,
 * como en Ajustes). El icono sale del tema aplicado en <html> con la variante
 * `dark:`, así coincide desde el primer pintado sin leer nada en el servidor.
 */
export function ThemeToggle() {
  return (
    <button
      type="button"
      onClick={() => setThemePref(document.documentElement.dataset.theme === "dark" ? "light" : "dark")}
      title="Modo claro / oscuro"
      className="hidden size-11 place-items-center lg:grid rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <AnimatedIcon name={Moon.displayName} className="size-5 dark:hidden">
        <Moon className="size-5 dark:hidden" aria-hidden />
      </AnimatedIcon>
      <AnimatedIcon name={Sun.displayName} className="hidden size-5 dark:inline-flex">
        <Sun className="hidden size-5 dark:block" aria-hidden />
      </AnimatedIcon>
      <span className="sr-only dark:hidden">Activar modo oscuro</span>
      <span className="sr-only hidden dark:inline">Activar modo claro</span>
    </button>
  );
}

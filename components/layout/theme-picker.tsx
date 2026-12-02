"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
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

function write(pref: ThemePref) {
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
            onClick={() => write(value)}
            className={cn(
              "flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm transition-colors",
              active ? "bg-surface font-bold text-foreground shadow-sm" : "font-semibold text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {label}
          </button>
        );
      })}
    </div>
  );
}

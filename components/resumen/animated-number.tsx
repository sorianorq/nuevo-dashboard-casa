"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatAmount, formatPercent } from "@/lib/format";

type Kind = "amount" | "percent" | "integer";

const FORMAT: Record<Kind, (v: number) => string> = {
  amount: formatAmount,
  percent: formatPercent,
  integer: (v) => Math.round(v).toLocaleString("es-ES"),
};

const DURATION = 700;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Cifra animada:
 * - la primera vez cuenta desde 0 cuando entra en pantalla (no antes: las de
 *   abajo se animan al llegar a ellas);
 * - si el valor cambia (otro mes, otro Balance), pasa del valor anterior al
 *   nuevo, sin volver a 0.
 * 0,7 s frenando al final. Sin animación con «reducir movimiento». El servidor
 * la pinta ya con su valor (se lee sin JavaScript) y el lector de pantalla
 * lee siempre el valor final.
 */
export function AnimatedNumber({ value, kind }: { value: number; kind: Kind }) {
  const [shown, setShown] = useState(value);
  const box = useRef<HTMLSpanElement>(null);
  const from = useRef<number | null>(null); // null = aún no se ha visto
  const raf = useRef(0);

  const run = (start: number, end: number) => {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / DURATION);
      setShown(start + (end - start) * easeOut(t));
      if (t < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };

  // Al hidratar: si va a animarse, se queda en 0 hasta que se vea. Todos los
  // cambios de estado van en requestAnimationFrame (nunca dentro del efecto).
  useLayoutEffect(() => {
    if (from.current !== null || reduced()) return;
    raf.current = requestAnimationFrame(() => setShown(0));
    return () => cancelAnimationFrame(raf.current);
  }, []);

  useEffect(() => {
    if (reduced()) {
      from.current = value;
      raf.current = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(raf.current);
    }
    if (from.current !== null) {
      // Cambio de valor: del anterior al nuevo.
      const start = from.current;
      from.current = value;
      if (start !== value) run(start, value);
      return () => cancelAnimationFrame(raf.current);
    }
    // Primera vez: cuando se vea.
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        from.current = value;
        run(0, value);
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf.current);
    };
  }, [value]);

  return (
    <span ref={box}>
      <span aria-hidden>{FORMAT[kind](shown)}</span>
      <span className="sr-only">{FORMAT[kind](value)}</span>
    </span>
  );
}

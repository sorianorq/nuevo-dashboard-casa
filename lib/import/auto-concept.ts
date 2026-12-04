import { similarityKey } from "./normalize";

/** Movimiento anterior con concepto (mismo Balance). */
export type ConceptUse = { description: string; conceptId: string; date: string };

/** Usos mínimos de una descripción y cuántos de los últimos tienen que coincidir. */
const MIN_USES = 2;
const LAST_USES = 3;

/**
 * Concepto que se pone solo al importar un movimiento (decisión de Ricardo,
 * 04/12/2026): el de los movimientos anteriores del mismo Balance con la misma
 * descripción (sin números, como `proposeConcepts`), solo si esa descripción
 * se ha visto al menos 2 veces y sus 3 últimos usos llevan el mismo concepto,
 * y ese concepto se puede usar (`allowed`). Si no, null: queda «Sin concepto»
 * para revisarlo. Probado con el historial: 79 % de los movimientos, 1 fallo
 * en 586.
 */
export function buildAutoConcept(history: ConceptUse[], allowed: Set<string>) {
  const byKey = new Map<string, ConceptUse[]>();
  for (const h of history) {
    const key = similarityKey(h.description);
    if (!key) continue;
    const list = byKey.get(key);
    if (list) list.push(h);
    else byKey.set(key, [h]);
  }
  const decided = new Map<string, string | null>();
  for (const [key, list] of byKey) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    const last = list.slice(-LAST_USES);
    const c = last[0].conceptId;
    decided.set(key, list.length >= MIN_USES && last.every((h) => h.conceptId === c) && allowed.has(c) ? c : null);
  }
  return (description: string): string | null => decided.get(similarityKey(description)) ?? null;
}

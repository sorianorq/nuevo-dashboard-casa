import "server-only";
import type { Flow } from "@/lib/labels";
import { importHash } from "./hash";
import { duplicateKey, type ParsedRow } from "./normalize";

/** Lo ya guardado en una cuenta: sus import_hash y cuántos hay por clave fecha|importe|descripción. */
export type ExistingKeys = { hashes: Set<string>; keys: Map<string, number> };

/**
 * Duplicados. Las filas idénticas (fecha|importe|descripción normalizada) de un
 * mismo archivo son movimientos distintos (p. ej. dos transferencias iguales el
 * mismo día) y se numeran por orden de aparición. La aparición n.º k es
 * duplicada si su import_hash ya existe en la cuenta o si la cuenta ya tiene al
 * menos k movimientos con esa clave (también con la descripción tal como la
 * leía la app anterior). Así, volver a cargar el mismo archivo no duplica nada
 * y, si solo faltaba una de dos filas iguales, se importa solo esa.
 */
export function classify(accountId: string, rows: ParsedRow[], existing: ExistingKeys) {
  const occurrences = new Map<string, number>();
  return rows.map((r) => {
    const key = duplicateKey(r.date, r.amount, r.description);
    const occurrence = (occurrences.get(key) ?? 0) + 1;
    occurrences.set(key, occurrence);
    const hash = importHash(accountId, r, occurrence);
    const legacyKey = r.legacyDescription ? duplicateKey(r.date, r.amount, r.legacyDescription) : null;
    const saved = Math.max(existing.keys.get(key) ?? 0, legacyKey ? (existing.keys.get(legacyKey) ?? 0) : 0);
    const duplicate: "db" | null = existing.hashes.has(hash) || occurrence <= saved ? "db" : null;
    return { hash, duplicate };
  });
}

/**
 * Movimientos del banco: además de `classify`, el día del último movimiento
 * guardado (`last`), uno con el mismo importe que uno ya guardado ese día se
 * da por duplicado (el banco y los extractos antiguos describen distinto).
 */
export function markBankDuplicates(
  accountId: string,
  rows: ParsedRow[],
  existing: ExistingKeys,
  last: { date: string; amounts: number[] } | null,
) {
  const status = classify(accountId, rows, existing);
  const sameDay = new Map<number, number>();
  for (const a of last?.amounts ?? []) sameDay.set(a, (sameDay.get(a) ?? 0) + 1);
  return rows.map((r, i) => {
    let duplicate = status[i].duplicate;
    if (!duplicate && last && r.date === last.date) {
      const left = sameDay.get(r.amount) ?? 0;
      if (left > 0) {
        sameDay.set(r.amount, left - 1);
        duplicate = "db";
      }
    }
    return { ...r, duplicate };
  });
}

/**
 * Tipo con el que entra un movimiento nuevo: siempre normal. El recibo mensual
 * de la American Express vuelve a contar como gasto de Casa (concepto «Amex»,
 * que pone el concepto automático por el historial), porque la lista de la Amex
 * es un registro aparte que no suma en ningún Balance (decisión de Ricardo,
 * 14/12/2026; sustituye a la del 04/12, cuando el recibo era liquidación de
 * tarjeta). Los movimientos que ya son `card_settlement` no se tocan.
 */
export function initialFlow(description: string, amount: number): Flow {
  void description;
  void amount;
  return "normal";
}

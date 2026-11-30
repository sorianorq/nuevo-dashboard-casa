/**
 * Búsqueda de texto de Movimientos. Funciones puras, válidas en servidor y
 * navegador. Cada palabra buscada tiene que aparecer en el texto, en
 * cualquier orden y como parte de una palabra; sin distinguir mayúsculas ni
 * acentos («comision isa» encuentra «COMISIÓN … ISABEL»).
 */

const MAX_WORDS = 8;

/** Minúsculas y sin acentos ni diéresis («Ñ» → «n»). */
export function normalizeText(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Palabras de la búsqueda, ya normalizadas y sin repetir. */
export function searchWords(q: string | undefined | null): string[] {
  if (!q) return [];
  return [...new Set(normalizeText(q).split(/\s+/).filter(Boolean))].slice(0, MAX_WORDS);
}

/** ¿Están todas las palabras en alguno de los textos? */
export function matchesWords(words: string[], ...texts: (string | null | undefined)[]): boolean {
  if (words.length === 0) return true;
  const haystack = normalizeText(texts.filter(Boolean).join(" "));
  return words.every((w) => haystack.includes(w));
}

/**
 * Patrón ILIKE amplio para una palabra: las vocales y la «n» valen por
 * cualquier letra (para que coincidan con su versión acentuada o «ñ»).
 * Solo preselecciona en la base de datos; el filtro exacto es `matchesWords`.
 */
export function looseLikePattern(word: string): string {
  const escaped = word.replace(/[\\%_]/g, (m) => `\\${m}`);
  return `%${escaped.replace(/[aeioun]/g, "_")}%`;
}

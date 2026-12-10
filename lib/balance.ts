/**
 * Balances (especificación, apartado 2). Hay una sola cuenta de acceso, que lo
 * ve todo, y tres Balances: Casa (principal), Ricardo y Andrea. Tipos y reglas
 * puras, sin acceso a datos.
 */

export const PEOPLE = ["andrea", "ricardo"] as const;
export type Person = (typeof PEOPLE)[number];

export const OWNERS = ["casa", "ricardo", "andrea"] as const;
export type Owner = (typeof OWNERS)[number];

export const OWNER_LABEL: Record<Owner, string> = {
  casa: "Casa",
  andrea: "Andrea",
  ricardo: "Ricardo",
};

export function isPerson(value: unknown): value is Person {
  return typeof value === "string" && (PEOPLE as readonly string[]).includes(value);
}

export function isOwner(value: unknown): value is Owner {
  return typeof value === "string" && (OWNERS as readonly string[]).includes(value);
}

/** Balance pedido por el navegador; si no es válido, Casa. */
export function parseOwner(value: unknown): Owner {
  return isOwner(value) ? value : "casa";
}

/** Balance de la pantalla según su ruta (/balances/<balance>/…), o null. */
export function ownerFromPath(pathname: string): Owner | null {
  const o = /^\/balances\/([a-z]+)(?:\/|$)/.exec(pathname)?.[1];
  return isOwner(o) ? o : null;
}

/** Ruta de la pantalla de un Balance. */
export const balancePath = (owner: Owner) => `/balances/${owner}`;

/** Mapeo de cuentas: accounts.ownership_scope → Balance. */
export function ownerFromOwnershipScope(scope: string | null): Owner | null {
  if (scope === "common") return "casa";
  if (scope === "andrea" || scope === "ricardo") return scope;
  return null;
}

export function ownershipScopeFromOwner(owner: Owner): "common" | Person {
  return owner === "casa" ? "common" : owner;
}

/** Balance desde el que se fue a conectar un banco (solo para volver a su pantalla). */
export const BANK_OWNER_COOKIE = "fc_banco_balance";

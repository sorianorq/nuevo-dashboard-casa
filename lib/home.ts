/**
 * Portada según el aparato (Ricardo, 14/12/2026): en el móvil, la pantalla
 * Amex (lo primero, Sabadell, Amex y la diferencia); en el ordenador, el
 * Balance de Casa. Solo decide adónde ir: no da acceso a nada.
 */
export function homePath(headers: { get(name: string): string | null }) {
  const hint = headers.get("sec-ch-ua-mobile");
  const ua = headers.get("user-agent") ?? "";
  const mobile = hint === "?1" || /Mobi|Android|iPhone|iPod/i.test(ua);
  return mobile ? "/amex" : "/balances/casa";
}

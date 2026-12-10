import type { MetadataRoute } from "next";

/**
 * App instalable (PWA): en el iPhone, Safari → Compartir → «Añadir a pantalla
 * de inicio». Se abre a pantalla completa, sin las barras del navegador.
 * Colores = token --bg de globals.css (el icono usa --hl y --on-hl).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Finanzas Casa",
    short_name: "Finanzas",
    description: "Contabilidad doméstica",
    lang: "es-ES",
    start_url: "/balances/casa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f4f2",
    theme_color: "#f4f4f2",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

import type { MetadataRoute } from "next";

/**
 * App instalable (PWA): en el iPhone, Safari → Compartir → «Añadir a pantalla
 * de inicio». Se abre a pantalla completa, sin las barras del navegador.
 * Colores = tokens --bg y --accent de globals.css.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Finanzas Casa",
    short_name: "Finanzas",
    description: "Contabilidad doméstica",
    lang: "es-ES",
    start_url: "/resumen",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f5f0",
    theme_color: "#f7f5f0",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

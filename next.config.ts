import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Redirecciones fijas (sin datos de la petición).
  async redirects() {
    return [
      { source: "/", destination: "/resumen", permanent: false },
      { source: "/contabilidad", destination: "/contabilidad/balances", permanent: false },
      // Movimientos (banco + gastos a mano + Amex) sustituye a Pagos y sale de Contabilidad.
      // La pantalla de extractos se quitó: los movimientos se traen del banco desde Movimientos.
      { source: "/contabilidad/movimientos/cargar", destination: "/movimientos", permanent: false },
      { source: "/movimientos/extractos", destination: "/movimientos", permanent: false },
      { source: "/contabilidad/movimientos/:path*", destination: "/movimientos/:path*", permanent: false },
      { source: "/pagos/amex", destination: "/movimientos?ver=amex", permanent: false },
      { source: "/pagos/personales", destination: "/movimientos?balance=personal", permanent: false },
      { source: "/pagos", destination: "/movimientos?balance=personal", permanent: false },
    ];
  },
  // pdfmake (PDF del asistente) con require de Node, sin empaquetar.
  serverExternalPackages: ["pdfmake"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

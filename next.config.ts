import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Redirecciones fijas (sin datos de la petición).
  async redirects() {
    // Direcciones de antes de los tres Balances (10/12/2026).
    const casa = "/balances/casa";
    return [
      // «/» lo decide el proxy: Amex en el móvil, Casa en el ordenador.
      { source: "/balances", destination: casa, permanent: false },
      { source: "/resumen", destination: casa, permanent: false },
      { source: "/contabilidad/presupuesto", destination: `${casa}?ver=presupuesto`, permanent: false },
      { source: "/contabilidad/flujo", destination: `${casa}/flujo`, permanent: false },
      { source: "/contabilidad/:path*", destination: casa, permanent: false },
      { source: "/movimientos/bancos", destination: `${casa}/bancos`, permanent: false },
      { source: "/movimientos/cuentas", destination: `${casa}/bancos`, permanent: false },
      { source: "/movimientos/:path*", destination: `${casa}?ver=movimientos`, permanent: false },
      { source: "/pagos/:path*", destination: `${casa}?ver=movimientos`, permanent: false },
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

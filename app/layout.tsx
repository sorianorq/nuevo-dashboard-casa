import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Finanzas Casa", template: "%s · Finanzas Casa" },
  description: "Contabilidad doméstica",
  robots: { index: false, follow: false },
  // Instalada en la pantalla de inicio del iPhone: a pantalla completa, con
  // este nombre bajo el icono (app/apple-icon.png) y la barra de estado clara.
  appleWebApp: { capable: true, title: "Finanzas", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  // Etiqueta antigua de Safari (iOS anteriores a 16.4 no leen el manifiesto).
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  // Barra del navegador con el fondo de la app (--bg claro u oscuro).
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f4f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0c" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${manrope.variable} h-full`} suppressHydrationWarning>
      <head>
        {/* Modo claro / oscuro antes de pintar (lib/theme.ts). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}

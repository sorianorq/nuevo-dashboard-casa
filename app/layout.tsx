import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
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
  themeColor: "#f4f4f2",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${manrope.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}

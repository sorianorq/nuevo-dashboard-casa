import { AppShell } from "@/components/layout/app-shell";

/**
 * Carcasa de la app (estática). La sesión se valida en el servidor dentro de
 * cada página, siempre tras <Suspense> (Cache Components). El proxy además
 * manda a /login si no hay sesión.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}

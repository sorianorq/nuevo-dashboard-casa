import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { UserAvatar, UserAvatarFallback } from "@/components/layout/user-avatar";

/**
 * Carcasa de la app (estática). La sesión se valida en el servidor dentro de
 * cada página y del avatar, siempre tras <Suspense> (Cache Components). El
 * proxy además manda a /login si no hay sesión.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell
      user={
        <Suspense fallback={<UserAvatarFallback />}>
          <UserAvatar />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}

import { AssistantProvider } from "@/components/asistente/assistant";
import { QuickAddProvider } from "./quick-add";
import { AddFab, TopBar } from "./top-bar";

/**
 * Layout responsive: barra superior en todos los anchos (con nombres desde
 * `lg`, solo iconos por debajo) y «+» flotante en el móvil.
 */
export function AppShell({
  user,
  children,
}: {
  /** Avatar del usuario de la barra superior (lee la sesión: va en Suspense). */
  user: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <QuickAddProvider>
      <AssistantProvider>
        <TopBar user={user} />
        <main
          id="contenido"
          className="mx-auto w-full max-w-[1240px] has-[[data-wide]]:max-w-[1840px] px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:px-8 lg:pt-8 lg:pb-24"
        >
          {children}
        </main>
        <AddFab />
      </AssistantProvider>
    </QuickAddProvider>
  );
}

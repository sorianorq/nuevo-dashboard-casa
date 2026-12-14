"use client";

import { createContext, useContext, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { SimpleExpenseForm } from "@/components/pagos/simple-expense-form";
import { quickAddDataAction } from "@/app/(app)/balances/payments-actions";

type QuickAddContextValue = { open: () => void };

const QuickAddContext = createContext<QuickAddContextValue | null>(null);

export function useQuickAdd() {
  const ctx = useContext(QuickAddContext);
  if (!ctx) throw new Error("useQuickAdd fuera de QuickAddProvider");
  return ctx;
}

/** Alta rápida de gasto (➕ en móvil, «+ Añadir gasto» en ordenador): el formulario sencillo, Amex u Otros (Ricardo, 14/12/2026). */
export function QuickAddProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [state, setState] = useState<{ today: string; key: number } | null>(null);
  const [, start] = useTransition();

  const value = useMemo(
    () => ({
      open: () => {
        setIsOpen(true);
        setState(null);
        start(async () => {
          const res = await quickAddDataAction();
          if (!res.ok) {
            toast.error(res.error);
            start(() => setIsOpen(false));
            return;
          }
          start(() => setState({ today: res.today, key: Date.now() }));
        });
      },
    }),
    [],
  );

  return (
    <QuickAddContext.Provider value={value}>
      {children}
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="pt-6">
            <SheetTitle className="text-[22px] font-extrabold tracking-tight">Nuevo gasto</SheetTitle>
            <SheetDescription>Amex u otros pagos. No suma en ningún Balance.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-2">
            {state ? (
              <SimpleExpenseForm
                key={state.key}
                payment={null}
                today={state.today}
                idPrefix="quick"
                onDone={() => setIsOpen(false)}
                onCancel={() => setIsOpen(false)}
              />
            ) : (
              <div className="space-y-3" aria-busy="true" aria-label="Cargando">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-11 w-full" />
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </QuickAddContext.Provider>
  );
}

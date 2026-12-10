"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * Tabla superpuesta de un Balance (Movimientos o Presupuesto). Está abierta
 * mientras la URL lleva «?ver=…»; al cerrarla se vuelve a `closeHref`, sin los
 * filtros de la tabla. En móvil ocupa toda la pantalla.
 */
export function BalanceOverlay({
  title,
  description,
  closeHref,
  children,
}: {
  title: string;
  description: string;
  closeHref: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [, start] = useTransition();

  const close = () => {
    setOpen(false);
    start(() => router.push(closeHref, { scroll: false }));
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-background p-0 sm:max-w-none lg:top-1/2 lg:left-1/2 lg:h-[92dvh] lg:w-[calc(100%-4rem)] lg:max-w-[1180px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-3xl">
        <header className="shrink-0 border-b px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pr-14 pb-3.5 lg:rounded-t-3xl lg:px-6">
          <DialogTitle className="text-[20px] leading-tight font-extrabold tracking-tight">{title}</DialogTitle>
          <DialogDescription className="mt-0.5 text-xs">{description}</DialogDescription>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:px-6 lg:pt-5">
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}

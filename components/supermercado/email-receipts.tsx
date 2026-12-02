"use client";

import { useState } from "react";
import { Check, Loader2, Mail, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatAmount, formatDate } from "@/lib/format";
import { usePurchaseEditor, type ReceiptRead } from "./purchase-editor";

/**
 * «Recibos del correo»: busca en Gmail los recibos de compra que llegan por
 * correo, los lee y deja añadir cada uno revisándolo en el editor de compras.
 * Los que ya están entre las compras (misma fecha y total) salen marcados.
 */

type Receipt =
  | {
      id: string;
      emailDate: string | null;
      ok: true;
      read: ReceiptRead & { date: string | null };
      duplicate: { id: string; date: string; store: string | null; total: number } | null;
    }
  | { id: string; emailDate: string | null; ok: false; problem: string };

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string; configured: boolean }
  | { status: "done"; days: number; receipts: Receipt[] };

/** Días desde el 1 de enero del año pasado hasta hoy (para «Buscar desde …»). */
function daysSinceLastYear() {
  const now = new Date();
  const year = now.getFullYear() - 1;
  const days = Math.ceil((now.getTime() - new Date(year, 0, 1).getTime()) / 86_400_000) + 1;
  return { year, days };
}

export function EmailReceiptsButton() {
  const [sinceLastYear] = useState(daysSinceLastYear);
  const { openWithReceipt } = usePurchaseEditor();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ status: "idle" });
  // Recibos añadidos en esta sesión (para marcarlos sin volver a buscar).
  const [added, setAdded] = useState<Set<string>>(new Set());

  const search = async (days: number) => {
    setState({ status: "loading" });
    const res = await fetch(`/api/supermercado/correo?dias=${days}`)
      .then((r) => r.json())
      .catch(() => null);
    if (!res?.ok) {
      setState({ status: "error", message: res?.error ?? "No se pudo consultar el correo.", configured: res?.configured !== false });
      return;
    }
    setState({ status: "done", days: res.days, receipts: res.receipts });
  };

  const show = () => {
    setOpen(true);
    if (state.status === "idle" || state.status === "error") void search(90);
  };

  const review = (r: Extract<Receipt, { ok: true }>) => {
    setAdded((s) => new Set(s).add(r.id));
    setOpen(false);
    openWithReceipt(r.read);
  };

  const found = state.status === "done" ? state.receipts : [];
  const pending = found.filter((r) => r.ok && !r.duplicate && !added.has(r.id)).length;

  return (
    <>
      <Button variant="outline" onClick={show} className="h-11 rounded-xl px-4">
        <Mail aria-hidden /> Recibos del correo
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Recibos del correo</DialogTitle>
            <DialogDescription>
              Recibos de compra que llegan por correo (Cobardes y Gallinas). Revisa cada uno antes de añadirlo; nada se guarda
              solo.
            </DialogDescription>
          </DialogHeader>

          {state.status === "loading" || state.status === "idle" ? (
            <p role="status" className="flex items-center gap-3 rounded-xl border p-4 text-sm">
              <Loader2 className="size-5 animate-spin text-brand" aria-hidden />
              <span>
                <strong className="block">Buscando en el correo…</strong>
                <span className="text-muted-foreground">Cada recibo se lee con IA: puede tardar hasta un minuto.</span>
              </span>
            </p>
          ) : state.status === "error" ? (
            <div role="alert" className="space-y-2 rounded-xl border border-warning/40 p-4 text-sm">
              <p className="flex gap-2 font-semibold">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                {state.message}
              </p>
              {!state.configured && (
                <p className="text-muted-foreground">
                  Hay que crear una contraseña de aplicación en la cuenta de Google y guardarla en Vercel. Pídeselo a Claude.
                </p>
              )}
            </div>
          ) : found.length === 0 ? (
            <p className="rounded-xl border p-4 text-sm text-muted-foreground">
              No hay recibos en el correo de los últimos {state.days} días.
            </p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {found.length} {found.length === 1 ? "recibo" : "recibos"} en los últimos {state.days} días ·{" "}
                {pending === 0 ? "todos están ya en tus compras" : `${pending} por añadir`}
              </p>
              <ul className="max-h-[55vh] divide-y overflow-y-auto rounded-xl border">
                {found.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-3 py-2.5">
                    {r.ok ? (
                      <>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{r.read.store ?? "Sin tienda"}</span>
                          <span className="block text-xs text-muted-foreground">
                            {r.read.date ? formatDate(r.read.date) : "Sin fecha"} · {r.read.lines.length}{" "}
                            {r.read.lines.length === 1 ? "línea" : "líneas"}
                          </span>
                        </span>
                        <span className="text-sm font-semibold tabular-nums">
                          {formatAmount(r.read.total ?? r.read.lines.reduce((s, l) => s + l.amount, 0))}
                        </span>
                        {r.duplicate || added.has(r.id) ? (
                          <span className="flex min-h-11 w-24 items-center justify-end gap-1 text-xs font-semibold text-positive">
                            <Check className="size-3.5" aria-hidden />
                            {r.duplicate ? "Ya está" : "Abierto"}
                          </span>
                        ) : (
                          <Button size="sm" className="h-11 w-24 rounded-xl" onClick={() => review(r)}>
                            Añadir
                          </Button>
                        )}
                      </>
                    ) : (
                      <span className="flex min-w-0 flex-1 gap-2 text-xs text-muted-foreground">
                        <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden />
                        <span>
                          Correo del {r.emailDate ? formatDate(r.emailDate) : "—"}: {r.problem}
                        </span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          <DialogFooter className="gap-2">
            {state.status === "done" && state.days < 400 && (
              <Button variant="outline" onClick={() => void search(400)}>
                Buscar en el último año
              </Button>
            )}
            {state.status === "done" && state.days < sinceLastYear.days && (
              <Button variant="outline" onClick={() => void search(sinceLastYear.days)}>
                Buscar desde {sinceLastYear.year}
              </Button>
            )}
            {state.status === "error" && state.configured && (
              <Button variant="outline" onClick={() => void search(90)}>
                Reintentar
              </Button>
            )}
            <Button onClick={() => setOpen(false)}>Cerrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

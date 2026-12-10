"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PaymentForm } from "@/components/pagos/payment-form";
import type { Payment } from "@/lib/calc/pagos";
import type { ManualForm } from "./movements-list";

/** Editar desde Movimientos un gasto de la Amex o apuntado a mano. */
export function ManualPaymentDialog({ payment, form, onClose }: { payment: Payment; form: ManualForm; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar gasto</DialogTitle>
          <DialogDescription>{payment.wallet === "amex" ? "American Express" : "Apuntado a mano"}</DialogDescription>
        </DialogHeader>
        <PaymentForm
          methods={form.methods}
          payment={payment}
          concepts={form.concepts}
          history={form.history}
          today={form.today}
          idPrefix="mov"
          onDone={onClose}
          onCancel={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}

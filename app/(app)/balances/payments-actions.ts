"use server";

import { refresh } from "next/cache";
import {
  addSumanzaCharge,
  createPaymentMethod,
  deletePayment,
  getDataContext,
  spreadAmexConcept,
  savePayment,
  saveSimpleExpense,
  type PaymentInput,
  type SimpleExpenseInput,
} from "@/lib/data";
import { todayIso } from "@/lib/months";
import type { PaymentMethodKind } from "@/lib/calc/pagos";
import { isPerson } from "@/lib/balance";

/**
 * Acciones de los gastos de la Amex y apuntados a mano. La sesión se vuelve a
 * leer en el servidor; las reglas (Balance, concepto) están en lib/data.
 */

export type ActionResult<T> = ({ ok: true } & T) | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    console.error(e);
    const message = e instanceof Error ? e.message : "";
    if (/andrea_concepts_user_id_concept_key/.test(message)) {
      return { ok: false, error: "Ya tienes un concepto con ese nombre en otro Balance: falta el script 09 (un nombre por Balance)." };
    }
    if (/row-level security|permission denied/i.test(message)) {
      return { ok: false, error: "Sin permiso para guardar este gasto." };
    }
    return { ok: false, error: message || "No se pudo completar la acción." };
  }
}

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

function validInput(v: unknown): v is PaymentInput {
  const i = v as PaymentInput;
  return (
    !!i &&
    typeof i.date === "string" &&
    typeof i.description === "string" &&
    typeof i.amount === "number" &&
    typeof i.amex === "boolean" &&
    typeof i.owner === "string" &&
    typeof i.pending === "boolean" &&
    (i.conceptId === null || isId(i.conceptId)) &&
    (i.paymentMethodId === null || isId(i.paymentMethodId)) &&
    typeof i.comment === "string"
  );
}

/** `spread`: pone también el concepto a los demás gastos de ese comercio que no tienen (Amex). */
export async function savePaymentAction(id: string | null, input: PaymentInput, spread = false) {
  return run(async () => {
    if ((id !== null && !isId(id)) || !validInput(input)) throw new Error("Datos no válidos.");
    const result = await savePayment(id, input);
    const others = spread === true && input.amex ? await spreadAmexConcept(result.id) : 0;
    refresh();
    return { ...result, others };
  });
}

/** Formulario sencillo: Amex u Otros (no suman en ningún Balance). */
export async function saveSimpleExpenseAction(id: string | null, input: SimpleExpenseInput) {
  return run(async () => {
    const i = input as SimpleExpenseInput;
    const valid =
      !!i &&
      (i.kind === "amex" || i.kind === "otros") &&
      typeof i.date === "string" &&
      typeof i.description === "string" &&
      typeof i.amount === "number" &&
      typeof i.payer === "string" &&
      typeof i.pending === "boolean";
    if ((id !== null && !isId(id)) || !valid) throw new Error("Datos no válidos.");
    const result = await saveSimpleExpense(id, i);
    refresh();
    return result;
  });
}

export async function deletePaymentAction(id: string) {
  return run(async () => {
    if (!isId(id)) throw new Error("Datos no válidos.");
    await deletePayment(id);
    refresh();
    return {};
  });
}

/** Amex: añade a la app un cargo de Sumanza que faltaba (se lee de Sumanza en el servidor). */
export async function addSumanzaChargeAction(id: string) {
  return run(async () => {
    if (!isId(id)) throw new Error("Datos no válidos.");
    const result = await addSumanzaCharge(id);
    refresh();
    return result;
  });
}

export async function newPaymentMethodAction(name: string, kind: PaymentMethodKind, person: string) {
  return run(async () => {
    if (typeof name !== "string" || typeof kind !== "string" || !isPerson(person)) throw new Error("Datos no válidos.");
    const method = await createPaymentMethod(name, kind, person);
    return { method };
  });
}

/** Datos para abrir el alta rápida (➕) desde cualquier pantalla. */
export async function quickAddDataAction() {
  return run(async () => {
    // Sesión antes de leer la fecha de hoy.
    await getDataContext();
    return { today: todayIso() };
  });
}

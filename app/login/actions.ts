"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { homePath } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error?: string; email?: string };

export async function signIn(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"));

  if (!email || !password) {
    return { error: "Escribe tu email y tu contraseña.", email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: "Email o contraseña incorrectos.", email };
  }

  redirect(next === "/" ? homePath(await headers()) : next);
}

/** Solo rutas internas: evita redirecciones abiertas. */
function safeNext(value: FormDataEntryValue | null) {
  const v = typeof value === "string" ? value : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\")
    ? v
    : "/"; // el proxy lleva a la portada (Amex en el móvil, Casa en el ordenador)
}

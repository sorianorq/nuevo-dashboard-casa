import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isPerson, OWNERS, parseOwner, type Owner, type Person } from "@/lib/balance";

export type Session = {
  userId: string;
  email: string;
};

/**
 * Contexto de datos ya validado en el servidor. Todas las funciones de
 * lib/data/ lo reciben y filtran por `owner` (Balance).
 */
export type DataContext = Session & {
  /** Balance de la pantalla. */
  owner: Owner;
  /** Persona del Balance; en Casa, Ricardo (dueño por defecto de lo que pide una persona). */
  person: Person;
  /** Todos los Balances: la única cuenta lo ve todo. */
  allowedOwners: Owner[];
};

/**
 * La cuenta de la sesión, validada contra Supabase Auth. Solo entran las
 * cuentas dadas de alta en `user_roles` (los permisos de la base de datos salen
 * de ahí); con cualquier otra, /sin-acceso. Una vez por petición (React cache).
 */
export const getSession = cache(async (): Promise<Session> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (error || !data) redirect("/sin-acceso");

  return { userId: user.id, email: user.email ?? "" };
});

/** Contexto de un Balance (casa | ricardo | andrea); sin él, Casa. */
export async function getDataContext(balance?: unknown): Promise<DataContext> {
  const session = await getSession();
  const owner = parseOwner(balance);
  return { ...session, owner, person: isPerson(owner) ? owner : "ricardo", allowedOwners: [...OWNERS] };
}

/** Lanza si el Balance no existe. Úsala en cada consulta. */
export function assertOwner(ctx: Pick<DataContext, "allowedOwners">, owner: Owner) {
  if (!ctx.allowedOwners.includes(owner)) throw new Error("Balance no válido");
}

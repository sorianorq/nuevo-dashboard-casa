import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente de Supabase con la clave de servicio: se salta RLS. SOLO para la
 * importación automática de recibos del correo y de la Amex (tarea diaria de Vercel,
 * app/api/cron/diario), que no tiene sesión de usuario (autorizado por
 * Ricardo, 02/12/2026) y de los movimientos de los bancos conectados
 * (lib/data/bank-auto.ts, autorizado por Ricardo, 04/12/2026), y para leer el enlace con el banco de la cuenta
 * principal de Casa y enseñar su saldo a Ricardo y a Andrea (casaMainBalance;
 * autorizado por Ricardo, 03/12/2026). Fuera de eso, nunca desde pantallas ni
 * acciones de la app.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY para las importaciones automáticas.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

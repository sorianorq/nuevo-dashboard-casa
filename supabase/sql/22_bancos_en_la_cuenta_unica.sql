-- =====================================================================
-- Finanzas Casa · Script 22 · Pasar las conexiones de bancos a la cuenta única
-- =====================================================================
-- Petición de Ricardo (10/12/2026): un único usuario. Cada conexión con un
-- banco es de la cuenta que la hizo y solo esa la ve. Este script las pone
-- todas a nombre de la cuenta única, sin tener que volver a dar el permiso.
--
-- Ejecutar EL DÍA DEL CAMBIO, al publicar la app nueva y después del script
-- 21. Antes no: en la app actual, quien conectó un banco dejaría de ver su
-- saldo y de poder traer sus movimientos con el botón.
--
-- Antes de ejecutar: sustituye CORREO_DE_LA_CUENTA (las dos veces) por el
-- mismo correo del script 21. No guardes el fichero con el correo real.
--
-- Qué hace: cambia el dueño (user_id) en bank_sessions y bank_links.
-- Qué NO hace: no borra conexiones ni toca movimientos, cuentas o importes.
--
-- Ejecutar en Supabase → SQL Editor. Se puede ejecutar dos veces sin daño.
-- =====================================================================

-- 0. (Solo lectura) De quién es cada conexión ahora. Guarda el resultado,
--    por si quieres deshacerlo:
-- select s.id, s.aspsp_name, s.status, u.email, s.user_id
--   from public.bank_sessions s join auth.users u on u.id = s.user_id
--  order by s.aspsp_name;

begin;

do $$
declare
  cuenta uuid;
begin
  select id into cuenta from auth.users where lower(email) = lower('CORREO_DE_LA_CUENTA');
  if cuenta is null then
    raise exception 'No hay ninguna cuenta con ese correo: no se ha cambiado nada.';
  end if;
  update public.bank_sessions set user_id = cuenta where user_id <> cuenta;
  update public.bank_links set user_id = cuenta where user_id <> cuenta;
end $$;

commit;

-- Comprobación: todas las conexiones con el correo de la cuenta única.
select s.aspsp_name, s.status, u.email, count(l.account_id) as cuentas_enlazadas
  from public.bank_sessions s
  join auth.users u on u.id = s.user_id
  left join public.bank_links l on l.bank_session_id = s.id and l.user_id = s.user_id
 group by s.id, s.aspsp_name, s.status, u.email
 order by s.aspsp_name;

-- ---------------------------------------------------------------------
-- Deshacer (por cada conexión, con los datos del paso 0):
-- update public.bank_links    set user_id = 'USER_ID_ANTERIOR' where bank_session_id = 'ID_DE_LA_CONEXION';
-- update public.bank_sessions set user_id = 'USER_ID_ANTERIOR' where id = 'ID_DE_LA_CONEXION';
-- ---------------------------------------------------------------------

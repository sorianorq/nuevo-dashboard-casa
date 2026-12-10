-- =====================================================================
-- Finanzas Casa · Script 21 · Una sola cuenta que lo ve todo y un flujo
--                             de dinero por Balance
-- =====================================================================
-- Petición de Ricardo (10/12/2026): un único usuario que accede a todo y
-- tres Balances (Casa, Ricardo y Andrea), cada uno con lo suyo.
--
-- Se puede ejecutar YA, antes de publicar la app nueva: en la app actual
-- solo cambia que esa cuenta pasa a ver también el Balance de Andrea (sale
-- el selector de admin). Andrea sigue entrando como siempre.
--
-- Antes de ejecutar: sustituye CORREO_DE_LA_CUENTA (las dos veces) por el
-- correo de la cuenta que se va a quedar, tal como sale en
-- Authentication → Users. No guardes el fichero con el correo real.
--
-- Qué hace:
--   1. Da a esa cuenta el rol `admin` (ve y edita los tres Balances).
--   2. money_flow: deja guardar una fila por Balance (antes, solo «casa»).
-- Qué NO hace: no borra nada ni toca ningún movimiento, concepto o importe.
--
-- Ejecutar en Supabase → SQL Editor. Se puede ejecutar dos veces sin daño.
-- =====================================================================

-- 0. (Solo lectura) Cuentas y roles actuales. Apunta el rol que tenía la
--    cuenta, por si quieres deshacerlo:
-- select u.email, r.role
--   from auth.users u left join public.user_roles r on r.user_id = u.id
--  order by u.email;

begin;

insert into public.user_roles (user_id, role)
select u.id, 'admin'
  from auth.users u
 where lower(u.email) = lower('CORREO_DE_LA_CUENTA')
on conflict (user_id) do update set role = excluded.role;

alter table public.money_flow drop constraint if exists money_flow_id_check;
alter table public.money_flow
  add constraint money_flow_id_check check (id in ('casa', 'ricardo', 'andrea'));

commit;

-- Comprobación: debe salir una fila con role = admin. Si no sale ninguna,
-- el correo no coincide.
select u.email, r.role
  from auth.users u join public.user_roles r on r.user_id = u.id
 where lower(u.email) = lower('CORREO_DE_LA_CUENTA');

-- ---------------------------------------------------------------------
-- Deshacer (ROL_ANTERIOR = el que apuntaste en el paso 0). La restricción
-- antigua solo se puede volver a poner si no hay flujos de Ricardo o Andrea:
-- update public.user_roles set role = 'ROL_ANTERIOR'
--  where user_id = (select id from auth.users where lower(email) = lower('CORREO_DE_LA_CUENTA'));
-- alter table public.money_flow drop constraint money_flow_id_check;
-- alter table public.money_flow add constraint money_flow_id_check check (id = 'casa');
-- ---------------------------------------------------------------------

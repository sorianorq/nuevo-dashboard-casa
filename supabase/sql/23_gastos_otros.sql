-- =====================================================================
-- Finanzas Casa · Script 23 · Gastos «Otros» (registro aparte, como la Amex)
-- =====================================================================
-- Petición de Ricardo (14/12/2026): al imputar un gasto se elige Amex u
-- Otros. «Otros» son gastos que Ricardo o Andrea pagan sin la Amex; se
-- guardan en amex_expenses con wallet = 'otros', salen en su propia tabla
-- (fecha, importe, descripción, quién lo paga y si está pendiente) y, como
-- la Amex, no suman en ningún Balance.
--
-- Qué hace: cambia los permisos (RLS) de amex_expenses para que una cuenta
-- con rol pueda ver, crear, cambiar y borrar filas con wallet = 'otros',
-- igual que con wallet = 'amex'. Si la columna wallet tuviera una regla de
-- valores permitidos (check), le añade 'otros'.
-- Qué NO hace: no borra ni cambia ninguna fila, columna ni tipo.
--
-- Ejecutar en Supabase → SQL Editor. Se puede ejecutar dos veces sin daño.
-- =====================================================================

begin;

-- 1. Si wallet tiene una regla de valores permitidos, se añade 'otros'.
do $$
declare
  c record;
begin
  for c in
    select conname, pg_get_constraintdef(oid) as def
      from pg_constraint
     where conrelid = 'public.amex_expenses'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%wallet%'
       and pg_get_constraintdef(oid) not ilike '%otros%'
  loop
    raise notice 'Regla % antes: %', c.conname, c.def;
    execute format('alter table public.amex_expenses drop constraint %I', c.conname);
    execute format(
      'alter table public.amex_expenses add constraint %I check (wallet in (''amex'', ''otros'', ''casa'', ''ricardo'', ''andrea''))',
      c.conname
    );
  end loop;
end $$;

-- 2. Permisos: 'otros' como 'amex' (cualquier cuenta con rol).
drop policy if exists fc_amex_select on public.amex_expenses;
create policy fc_amex_select on public.amex_expenses for select to authenticated
  using (wallet in ('amex', 'otros') and cardinality(public.fc_allowed_owners()) > 0
         or wallet = any (public.fc_allowed_owners()));

drop policy if exists fc_amex_insert on public.amex_expenses;
create policy fc_amex_insert on public.amex_expenses for insert to authenticated
  with check ((wallet in ('amex', 'otros') and cardinality(public.fc_allowed_owners()) > 0
               or wallet = any (public.fc_allowed_owners()))
              and user_id = auth.uid());

drop policy if exists fc_amex_update on public.amex_expenses;
create policy fc_amex_update on public.amex_expenses for update to authenticated
  using (wallet in ('amex', 'otros') and cardinality(public.fc_allowed_owners()) > 0
         or wallet = any (public.fc_allowed_owners()))
  with check (wallet in ('amex', 'otros') and cardinality(public.fc_allowed_owners()) > 0
              or wallet = any (public.fc_allowed_owners()));

drop policy if exists fc_amex_delete on public.amex_expenses;
create policy fc_amex_delete on public.amex_expenses for delete to authenticated
  using (wallet in ('amex', 'otros') and cardinality(public.fc_allowed_owners()) > 0
         or wallet = any (public.fc_allowed_owners()));

commit;

-- ---------------------------------------------------------------------
-- Comprobación (solo lectura): deben salir 4 filas y todas con 'otros'.
-- ---------------------------------------------------------------------
select policyname, cmd, (coalesce(qual, '') || coalesce(with_check, '')) ilike '%otros%' as incluye_otros
  from pg_policies
 where schemaname = 'public'
   and tablename = 'amex_expenses'
   and policyname in ('fc_amex_select', 'fc_amex_insert', 'fc_amex_update', 'fc_amex_delete')
 order by policyname;

-- =====================================================================
-- Finanzas Casa · Script 20 · Conversaciones del asistente (IA)
-- =====================================================================
-- Petición de Ricardo (01/12/2026): un asistente dentro de la app al que
-- preguntar por los gastos y pedirle que diseñe o recalcule presupuestos,
-- con las conversaciones guardadas para retomarlas otro día.
--
-- Qué hace: CREA una tabla.
--   · assistant_conversations: una fila por conversación (título y los
--     mensajes tal como los usa la API de Claude, en jsonb).
--   · RLS: cada persona solo ve, crea, cambia y borra SUS conversaciones
--     (user_id = auth.uid()). Ni la otra persona ni admin las ven.
-- Qué NO hace: no cambia ninguna otra tabla, política ni dato. El asistente
-- lee los datos con la sesión de quien pregunta (los mismos permisos que
-- la app) y no guarda presupuestos sin que se pulse «Aplicar».
--
-- Ejecutar en Supabase → SQL Editor. Se puede ejecutar dos veces sin daño.
-- Al final hay cómo deshacerlo.
-- =====================================================================

begin;

create table if not exists public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  title text not null default 'Conversación',
  -- Mensajes de la API de Claude (usuario, asistente y resultados de herramientas).
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assistant_conversations_user_updated
  on public.assistant_conversations (user_id, updated_at desc);

alter table public.assistant_conversations enable row level security;

drop policy if exists fc_assistant_conversations_own on public.assistant_conversations;
create policy fc_assistant_conversations_own on public.assistant_conversations for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

commit;

-- Comprobación: debe devolver 1 política.
-- select tablename, policyname from pg_policies where schemaname = 'public' and tablename = 'assistant_conversations';

-- Deshacer:
-- drop table if exists public.assistant_conversations;

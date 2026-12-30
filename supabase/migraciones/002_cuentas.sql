-- Hierro y Ceniza: cuentas de jugador. Versión 1 del esquema.
--
-- profiles        una fila por persona: alias, emblema y preferencias
-- player_stats    totales; solo los escribe el servidor, recalculándolos desde matches
-- roster_presets  listas de comando guardadas
-- matches         una fila por persona y batalla, vista desde su bando
--
-- Aislamiento: cada persona solo ve y toca sus filas. Quien no ha iniciado sesión no llega a ninguna tabla.
-- El proyecto de Supabase puede compartirse con otras apps: el alta automática solo actúa si el registro
-- viene marcado con {"app": "hierro-y-ceniza"}, y un fallo suyo nunca impide crear la cuenta.

/* ───────── tablas ───────── */
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  alias text not null default 'Comandante' check (char_length(btrim(alias)) between 2 and 24),
  emblema text not null default 'kasrkin' check (emblema ~ '^[a-z0-9-]{1,60}$'),
  preferencias jsonb not null default '{}'::jsonb check (jsonb_typeof(preferencias) = 'object' and octet_length(preferencias::text) <= 8000),
  schema_version integer not null default 1 check (schema_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.player_stats (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  partidas integer not null default 0,
  victorias integer not null default 0,
  derrotas integer not null default 0,
  empates integer not null default 0,
  turnos integer not null default 0,
  objetivos integer not null default 0,
  puntos integer not null default 0,
  bajas integer not null default 0,
  bajas_sufridas integer not null default 0,
  facciones jsonb not null default '{}'::jsonb,
  rivales jsonb not null default '{}'::jsonb,
  schema_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.roster_presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 60),
  equipo text not null check (equipo ~ '^[a-z0-9-]{1,60}$'),
  agentes jsonb not null check (jsonb_typeof(agentes) = 'array' and octet_length(agentes::text) <= 12000),
  objetos jsonb not null default '[]'::jsonb check (jsonb_typeof(objetos) = 'array' and octet_length(objetos::text) <= 2000),
  tactica text check (tactica is null or tactica ~ '^[a-z0-9-]{1,40}$'),
  borrado_en timestamptz,
  schema_version integer not null default 1 check (schema_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Identificador de la batalla en el dispositivo: guardar dos veces la misma nunca la duplica.
  clave text not null check (clave ~ '^[A-Za-z0-9_-]{3,80}$'),
  nombre text not null check (char_length(nombre) between 1 and 120),
  modo text not null check (modo in ('tablero', 'mesa')),
  contra text not null check (contra in ('ia', 'persona', 'online')),
  nivel_ia text check (nivel_ia is null or nivel_ia in ('recluta', 'veterano', 'tactico', 'elite')),
  -- Bando de quien guarda. Vacío si no llevaba ninguno: esa batalla no suma a sus totales.
  lado smallint check (lado is null or lado in (0, 1)),
  equipo text not null check (char_length(equipo) between 1 and 60),
  equipo_rival text not null check (char_length(equipo_rival) between 1 and 60),
  rival text not null default '' check (char_length(rival) <= 60),
  critica text not null check (char_length(critica) <= 40),
  mapa text not null check (char_length(mapa) <= 40),
  estado text not null check (estado in ('en-curso', 'terminada')),
  resultado text check (resultado is null or resultado in ('victoria', 'derrota', 'empate')),
  turnos smallint not null default 0 check (turnos between 0 and 4),
  puntos smallint not null default 0 check (puntos between 0 and 99),
  puntos_rival smallint not null default 0 check (puntos_rival between 0 and 99),
  objetivos smallint not null default 0 check (objetivos between 0 and 99),
  bajas smallint not null default 0 check (bajas between 0 and 99),
  bajas_sufridas smallint not null default 0 check (bajas_sufridas between 0 and 99),
  -- Batalla completa, solo mientras se pueda continuar o si se ha archivado.
  partida jsonb check (partida is null or octet_length(partida::text) <= 600000),
  rev integer not null default 0 check (rev >= 0),
  iniciada_en timestamptz not null default now(),
  terminada_en timestamptz,
  borrado_en timestamptz,
  schema_version integer not null default 1 check (schema_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint matches_una_por_batalla unique (user_id, clave),
  constraint matches_resultado_al_terminar check (estado = 'terminada' or resultado is null)
);
comment on table public.profiles is 'Hierro y Ceniza: perfil de cada jugador.';
comment on table public.player_stats is 'Hierro y Ceniza: totales de cada jugador. Los calcula el servidor desde matches.';
comment on table public.roster_presets is 'Hierro y Ceniza: listas de comando guardadas.';
comment on table public.matches is 'Hierro y Ceniza: batallas de cada jugador, terminadas y en curso.';

/* ───────── índices ───────── */
-- Las claves ajenas y la sincronización «dame lo que ha cambiado desde…» van por aquí.
create index if not exists roster_presets_cambios on public.roster_presets (user_id, updated_at);
create index if not exists matches_cambios on public.matches (user_id, updated_at);
create index if not exists matches_historial on public.matches (user_id, iniciada_en desc) where borrado_en is null;

/* ───────── funciones internas ───────── */
create or replace function public.hyc_tocar() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;

-- Un dispositivo atrasado no puede pisar una batalla más avanzada: gana siempre la revisión mayor.
create or replace function public.hyc_antes_de_batalla() returns trigger
language plpgsql set search_path = '' as $$
declare v_borrado timestamptz := new.borrado_en;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.matches m where m.user_id = new.user_id and m.clave = new.clave)
       and (select count(*) from public.matches m where m.user_id = new.user_id) >= 500 then raise exception 'limite_batallas'; end if;
    new.created_at := now();
  else
    if new.rev < old.rev then new := old; new.borrado_en := coalesce(old.borrado_en, v_borrado); end if;
    new.id := old.id; new.clave := old.clave; new.created_at := old.created_at;
  end if;
  if new.borrado_en is not null then new.partida := null; end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.hyc_antes_de_lista() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.roster_presets r where r.id = new.id)
     and (select count(*) from public.roster_presets r where r.user_id = new.user_id) >= 100 then raise exception 'limite_listas'; end if;
  new.created_at := now(); new.updated_at := now();
  return new;
end $$;

-- Los totales se rehacen enteros desde las batallas: repetir un envío no suma dos veces.
create or replace function public.hyc_recalcular(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  with mias as (
    select * from public.matches where user_id = p_user and estado = 'terminada' and lado is not null and borrado_en is null
  ), t as (
    select count(*)::int as partidas, count(*) filter (where resultado = 'victoria')::int as victorias, count(*) filter (where resultado = 'derrota')::int as derrotas,
      count(*) filter (where resultado = 'empate')::int as empates, coalesce(sum(turnos), 0)::int as turnos, coalesce(sum(objetivos), 0)::int as objetivos,
      coalesce(sum(puntos), 0)::int as puntos, coalesce(sum(bajas), 0)::int as bajas, coalesce(sum(bajas_sufridas), 0)::int as bajas_sufridas from mias
  ), f as (
    select coalesce(jsonb_object_agg(equipo, jsonb_build_object('partidas', n, 'victorias', v)), '{}'::jsonb) as facciones
    from (select equipo, count(*) as n, count(*) filter (where resultado = 'victoria') as v from mias group by equipo) x
  ), r as (
    select coalesce(jsonb_object_agg(quien, jsonb_build_object('partidas', n, 'victorias', v)), '{}'::jsonb) as rivales
    from (select coalesce(nivel_ia, contra) as quien, count(*) as n, count(*) filter (where resultado = 'victoria') as v from mias group by 1) x
  )
  update public.player_stats s set partidas = t.partidas, victorias = t.victorias, derrotas = t.derrotas, empates = t.empates, turnos = t.turnos, objetivos = t.objetivos,
    puntos = t.puntos, bajas = t.bajas, bajas_sufridas = t.bajas_sufridas, facciones = f.facciones, rivales = r.rivales
  from t, f, r where s.user_id = p_user;
$$;
create or replace function public.hyc_tras_batalla() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.hyc_recalcular(case when tg_op = 'DELETE' then old.user_id else new.user_id end);
  return null;
end $$;

-- Alta automática al registrarse desde esta app.
create or replace function public.hyc_alta_de_cuenta() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_alias text := left(btrim(coalesce(new.raw_user_meta_data ->> 'alias', '')), 24);
begin
  if new.raw_user_meta_data ->> 'app' is distinct from 'hierro-y-ceniza' then return new; end if;
  begin
    insert into public.profiles (id, alias) values (new.id, case when char_length(v_alias) >= 2 then v_alias else 'Comandante' end) on conflict (id) do nothing;
    insert into public.player_stats (user_id) values (new.id) on conflict (user_id) do nothing;
  exception when others then raise warning 'hyc_alta_de_cuenta: %', sqlerrm;
  end;
  return new;
end $$;

/* ───────── funciones para la app ───────── */
-- Crea el perfil si falta (cuentas anteriores, altas desde otra app del proyecto) y lo devuelve con sus totales.
create or replace function public.hyc_asegurar_cuenta(p_alias text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := auth.uid(); v_alias text := left(btrim(coalesce(p_alias, '')), 24);
begin
  if v_id is null then raise exception 'sin_sesion'; end if;
  insert into public.profiles (id, alias) values (v_id, case when char_length(v_alias) >= 2 then v_alias else 'Comandante' end) on conflict (id) do nothing;
  insert into public.player_stats (user_id) values (v_id) on conflict (user_id) do nothing;
  return (select jsonb_build_object('perfil', to_jsonb(p), 'totales', to_jsonb(s)) from public.profiles p join public.player_stats s on s.user_id = p.id where p.id = v_id);
end $$;
-- Borra todo lo que esta app guarda de quien lo pide. No toca su usuario, que puede servirle en otras apps.
create or replace function public.hyc_borrar_datos() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  delete from public.profiles where id = auth.uid();
end $$;

/* ───────── disparadores ───────── */
create or replace trigger profiles_tocar before update on public.profiles for each row execute function public.hyc_tocar();
create or replace trigger player_stats_tocar before update on public.player_stats for each row execute function public.hyc_tocar();
create or replace trigger roster_presets_tocar before update on public.roster_presets for each row execute function public.hyc_tocar();
create or replace trigger roster_presets_limite before insert on public.roster_presets for each row execute function public.hyc_antes_de_lista();
create or replace trigger matches_antes before insert or update on public.matches for each row execute function public.hyc_antes_de_batalla();
create or replace trigger matches_totales_alta after insert or delete on public.matches for each row execute function public.hyc_tras_batalla();
create or replace trigger matches_totales_cambio after update on public.matches for each row
  when ((old.estado, old.resultado, old.lado, old.equipo, old.puntos, old.turnos, old.objetivos, old.bajas, old.bajas_sufridas, old.borrado_en)
    is distinct from (new.estado, new.resultado, new.lado, new.equipo, new.puntos, new.turnos, new.objetivos, new.bajas, new.bajas_sufridas, new.borrado_en))
  execute function public.hyc_tras_batalla();
create or replace trigger hyc_alta_de_cuenta after insert on auth.users for each row execute function public.hyc_alta_de_cuenta();

/* ───────── permisos y RLS ───────── */
alter table public.profiles enable row level security;
alter table public.player_stats enable row level security;
alter table public.roster_presets enable row level security;
alter table public.matches enable row level security;
revoke all on table public.profiles, public.player_stats, public.roster_presets, public.matches from public, anon, authenticated;
grant select on table public.profiles, public.player_stats to authenticated;
grant update (alias, emblema, preferencias, schema_version) on table public.profiles to authenticated;
grant select, insert, update, delete on table public.roster_presets, public.matches to authenticated;

create policy "Cada persona ve su perfil" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Cada persona edita su perfil" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Cada persona ve sus totales" on public.player_stats for select to authenticated using (user_id = (select auth.uid()));
create policy "Cada persona ve sus listas" on public.roster_presets for select to authenticated using (user_id = (select auth.uid()));
create policy "Cada persona crea sus listas" on public.roster_presets for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Cada persona edita sus listas" on public.roster_presets for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Cada persona borra sus listas" on public.roster_presets for delete to authenticated using (user_id = (select auth.uid()));
create policy "Cada persona ve sus batallas" on public.matches for select to authenticated using (user_id = (select auth.uid()));
create policy "Cada persona crea sus batallas" on public.matches for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Cada persona edita sus batallas" on public.matches for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Cada persona borra sus batallas" on public.matches for delete to authenticated using (user_id = (select auth.uid()));

revoke execute on function public.hyc_tocar(), public.hyc_antes_de_batalla(), public.hyc_antes_de_lista(), public.hyc_recalcular(uuid), public.hyc_tras_batalla(), public.hyc_alta_de_cuenta() from public, anon, authenticated;
revoke execute on function public.hyc_asegurar_cuenta(text), public.hyc_borrar_datos() from public, anon;
grant execute on function public.hyc_asegurar_cuenta(text), public.hyc_borrar_datos() to authenticated;

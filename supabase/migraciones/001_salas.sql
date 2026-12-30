-- Hierro y Ceniza: salas para dos jugadores.
-- La tabla está cerrada (RLS sin políticas y sin permisos): solo se llega a ella mediante estas funciones,
-- que exigen el código de la sala y, para leer o escribir una batalla, el testigo secreto de cada jugador.
create table if not exists public.hyc_salas (
  codigo text primary key check (codigo ~ '^[A-HJ-NP-Z2-9]{6}$'),
  creada timestamptz not null default now(),
  tocada timestamptz not null default now(),
  testigo_a text not null,
  testigo_b text,
  oferta jsonb not null,
  equipos jsonb,
  estado jsonb,
  version integer not null default 0
);
comment on table public.hyc_salas is 'Hierro y Ceniza: salas online de dos jugadores. Caducan a los 14 días sin uso.';
create index if not exists hyc_salas_tocada on public.hyc_salas (tocada);
alter table public.hyc_salas enable row level security;
revoke all on table public.hyc_salas from public, anon, authenticated;

create or replace function public.hyc_crear(p_oferta jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_codigo text; v_testigo text := gen_random_uuid()::text; v_bytes bytea;
begin
  if p_oferta is null or octet_length(p_oferta::text) > 120000 then raise exception 'oferta_invalida'; end if;
  delete from public.hyc_salas where tocada < now() - interval '14 days' or (estado is null and creada < now() - interval '1 day');
  if (select count(*) from public.hyc_salas) >= 200 then raise exception 'sin_sitio'; end if;
  for i in 1..12 loop
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    v_codigo := '';
    -- Se saltan los bytes 6 y 8 del UUID, que llevan bits fijos.
    for k in 0..5 loop v_codigo := v_codigo || substr(letras, 1 + get_byte(v_bytes, k) % 32, 1); end loop;
    begin
      insert into public.hyc_salas (codigo, testigo_a, oferta) values (v_codigo, encode(sha256(convert_to(v_testigo, 'UTF8')), 'hex'), p_oferta);
      return jsonb_build_object('codigo', v_codigo, 'testigo', v_testigo);
    exception when unique_violation then continue;
    end;
  end loop;
  raise exception 'sin_sitio';
end $$;

create or replace function public.hyc_mirar(p_codigo text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('oferta', case when testigo_b is null then oferta end, 'libre', testigo_b is null) from public.hyc_salas where codigo = upper(p_codigo)
$$;

create or replace function public.hyc_unirse(p_codigo text, p_equipos jsonb, p_estado jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_testigo text := gen_random_uuid()::text;
begin
  if p_equipos is null or p_estado is null or octet_length(p_equipos::text) > 400000 or octet_length(p_estado::text) > 300000 then raise exception 'estado_invalido'; end if;
  update public.hyc_salas set testigo_b = encode(sha256(convert_to(v_testigo, 'UTF8')), 'hex'), equipos = p_equipos, estado = p_estado, version = 1, tocada = now()
    where codigo = upper(p_codigo) and testigo_b is null;
  if not found then raise exception 'sala_no_disponible'; end if;
  return jsonb_build_object('testigo', v_testigo, 'version', 1);
end $$;

create or replace function public.hyc_leer(p_codigo text, p_testigo text, p_desde integer default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.hyc_salas; h text := encode(sha256(convert_to(coalesce(p_testigo, ''), 'UTF8')), 'hex');
begin
  select * into s from public.hyc_salas where codigo = upper(p_codigo) and (testigo_a = h or testigo_b = h);
  if not found then raise exception 'sala_no_encontrada'; end if;
  return jsonb_build_object('version', s.version, 'lado', case when s.testigo_a = h then 0 else 1 end)
    || case when s.version > coalesce(p_desde, 0) then jsonb_build_object('estado', s.estado) else '{}'::jsonb end
    || case when coalesce(p_desde, 0) = 0 then jsonb_build_object('equipos', s.equipos) else '{}'::jsonb end;
end $$;

-- Control de concurrencia: solo se escribe si nadie lo ha hecho desde la versión que tenía el jugador.
create or replace function public.hyc_guardar(p_codigo text, p_testigo text, p_esperada integer, p_estado jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare h text := encode(sha256(convert_to(coalesce(p_testigo, ''), 'UTF8')), 'hex'); v integer; s public.hyc_salas;
begin
  if p_estado is null or octet_length(p_estado::text) > 300000 then raise exception 'estado_invalido'; end if;
  update public.hyc_salas set estado = p_estado, version = version + 1, tocada = now()
    where codigo = upper(p_codigo) and (testigo_a = h or testigo_b = h) and version = p_esperada and testigo_b is not null
    returning version into v;
  if found then return jsonb_build_object('ok', true, 'version', v); end if;
  select * into s from public.hyc_salas where codigo = upper(p_codigo) and (testigo_a = h or testigo_b = h);
  if not found then raise exception 'sala_no_encontrada'; end if;
  return jsonb_build_object('ok', false, 'version', s.version, 'estado', s.estado);
end $$;

create or replace function public.hyc_cerrar(p_codigo text, p_testigo text) returns void
language sql security definer set search_path = '' as $$
  delete from public.hyc_salas where codigo = upper(p_codigo) and encode(sha256(convert_to(coalesce(p_testigo, ''), 'UTF8')), 'hex') in (testigo_a, coalesce(testigo_b, ''))
$$;

revoke all on function public.hyc_crear(jsonb), public.hyc_mirar(text), public.hyc_unirse(text, jsonb, jsonb), public.hyc_leer(text, text, integer), public.hyc_guardar(text, text, integer, jsonb), public.hyc_cerrar(text, text) from public;
grant execute on function public.hyc_crear(jsonb), public.hyc_mirar(text), public.hyc_unirse(text, jsonb, jsonb), public.hyc_leer(text, text, integer), public.hyc_guardar(text, text, integer, jsonb), public.hyc_cerrar(text, text) to anon, authenticated;

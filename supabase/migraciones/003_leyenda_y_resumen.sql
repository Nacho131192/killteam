-- Hierro y Ceniza: versión 3 del esquema. Solo toca la tabla matches de esta app y puede ejecutarse más de una vez.
--
-- 1. La IA tiene un quinto nivel, «leyenda».
-- 2. Cada batalla guarda un resumen breve (puntos por operación, daño, mejor agente…) para enseñarla en el perfil sin bajar la partida entera.

alter table public.matches drop constraint if exists matches_nivel_ia_check;
alter table public.matches add constraint matches_nivel_ia_check check (nivel_ia is null or nivel_ia in ('recluta', 'veterano', 'tactico', 'elite', 'leyenda'));

alter table public.matches add column if not exists resumen jsonb not null default '{}'::jsonb;
alter table public.matches drop constraint if exists matches_resumen_check;
alter table public.matches add constraint matches_resumen_check check (jsonb_typeof(resumen) = 'object' and octet_length(resumen::text) <= 4000);

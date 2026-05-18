-- =============================================
-- Agregar campos adicionales a profiles
-- Ejecutar en: Supabase > SQL Editor
-- =============================================

alter table public.profiles
  add column if not exists birth_date date,
  add column if not exists height_cm int,
  add column if not exists weight_kg int,
  add column if not exists mutualista text,
  add column if not exists phone text,
  add column if not exists emergency_contact text,
  add column if not exists emergency_phone text,
  add column if not exists jersey_size text check (jersey_size in ('XS','S','M','L','XL','XXL')),
  add column if not exists dominant_foot text check (dominant_foot in ('derecho','izquierdo','ambidiestro')),
  add column if not exists notes text;

-- Agregar índice único para el upsert de sync (equivalente a UNIQUE constraint)
create unique index if not exists idx_matches_date_opponent on public.matches (date, opponent);

-- =============================================
-- Ejemplo: importar partidos de muestra
-- (Ejecutar DESPUÉS de haber corrido supabase-schema.sql)
-- Reemplazá los valores con los datos reales de tu club.
-- =============================================

-- Obtener el ID de la temporada activa
do $$
declare
  season_uuid uuid;
begin
  select id into season_uuid from public.seasons where active = true limit 1;

  -- Jornada 1: Club Visitante A 1-2 Mi Club (Visitante, GANADO)
  insert into public.matches (season_id, date, time, venue, opponent, home_away, goals_for, goals_against, result, notes)
  values (
    season_uuid,
    '2026-01-15',
    '00:00',
    'Estadio Municipal',
    'Club Visitante A',
    'visitante',
    2, 1,
    'ganado',
    'Jornada 1 - Grupo A'
  )
  on conflict do nothing;

  -- Jornada 2: Mi Club 1-2 Club Local B (Local, PERDIDO)
  insert into public.matches (season_id, date, time, venue, opponent, home_away, goals_for, goals_against, result, notes)
  values (
    season_uuid,
    '2026-01-22',
    '00:00',
    'Estadio Municipal',
    'Club Local B',
    'local',
    1, 2,
    'perdido',
    'Jornada 2 - Grupo A'
  )
  on conflict do nothing;

  -- Jornada 3: Club Visitante C 2-1 Mi Club (Visitante, PERDIDO)
  insert into public.matches (season_id, date, time, venue, opponent, home_away, goals_for, goals_against, result, notes)
  values (
    season_uuid,
    '2026-01-29',
    '00:00',
    'Estadio Municipal',
    'Club Visitante C',
    'visitante',
    1, 2,
    'perdido',
    'Jornada 3 - Grupo A'
  )
  on conflict do nothing;

end $$;

-- =============================================
-- Club Platform - Supabase Schema
-- Ejecutar en: Supabase > SQL Editor
-- =============================================

-- 1. PROFILES (extiende auth.users)
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  name text not null,
  nickname text,
  position text check (position in ('Arquero', 'Defensa', 'Mediocampista', 'Delantero')),
  dorsal int,
  photo_url text,
  role text not null default 'jugador' check (role in ('admin', 'jugador')),
  created_at timestamptz default now()
);

-- Auto-crear profile al registrar usuario
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', new.email), 'jugador');
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. SEASONS (temporadas)
create table public.seasons (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  liga_pro_id int,
  start_date date not null,
  end_date date,
  active boolean default true,
  created_at timestamptz default now()
);

-- Insertar temporada actual
insert into public.seasons (name, liga_pro_id, start_date, active)
values ('Torneo Verano 2024', 485, '2024-01-01', true);

-- 3. MATCHES (partidos)
create table public.matches (
  id uuid default gen_random_uuid() primary key,
  season_id uuid references public.seasons on delete set null,
  date date not null,
  time time,
  venue text,
  opponent text not null,
  home_away text not null check (home_away in ('local', 'visitante')),
  goals_for int,
  goals_against int,
  result text not null default 'pendiente' check (result in ('ganado', 'perdido', 'empate', 'pendiente')),
  notes text,
  created_at timestamptz default now()
);

-- 4. MATCH STATS (estadísticas individuales por partido)
create table public.match_stats (
  id uuid default gen_random_uuid() primary key,
  match_id uuid references public.matches on delete cascade not null,
  player_id uuid references public.profiles on delete cascade not null,
  goals int default 0,
  assists int default 0,
  yellow_cards int default 0,
  red_cards int default 0,
  played boolean default true,
  unique(match_id, player_id)
);

-- 5. PAYMENTS (pagos)
create table public.payments (
  id uuid default gen_random_uuid() primary key,
  player_id uuid references public.profiles on delete cascade not null,
  month text not null, -- formato: 'YYYY-MM'
  amount int not null default 400,
  paid boolean default false,
  paid_date date,
  notes text,
  created_at timestamptz default now(),
  unique(player_id, month)
);

-- 6. PHOTOS (galería)
create table public.photos (
  id uuid default gen_random_uuid() primary key,
  match_id uuid references public.matches on delete set null,
  url text not null,
  caption text,
  uploaded_at timestamptz default now()
);

-- =============================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================

alter table public.profiles enable row level security;
alter table public.seasons enable row level security;
alter table public.matches enable row level security;
alter table public.match_stats enable row level security;
alter table public.payments enable row level security;
alter table public.photos enable row level security;

-- Todos los usuarios autenticados pueden leer
create policy "Authenticated users can read profiles" on public.profiles for select to authenticated using (true);
create policy "Authenticated users can read seasons" on public.seasons for select to authenticated using (true);
create policy "Authenticated users can read matches" on public.matches for select to authenticated using (true);
create policy "Authenticated users can read match_stats" on public.match_stats for select to authenticated using (true);
create policy "Authenticated users can read payments" on public.payments for select to authenticated using (true);
create policy "Authenticated users can read photos" on public.photos for select to authenticated using (true);

-- Solo admin puede escribir
create policy "Admin can insert matches" on public.matches for insert to authenticated
  with check ((select role from public.profiles where id = (select auth.uid())) = 'admin');
create policy "Admin can update matches" on public.matches for update to authenticated
  using ((select role from public.profiles where id = (select auth.uid())) = 'admin');
create policy "Admin can insert match_stats" on public.match_stats for insert to authenticated
  with check ((select role from public.profiles where id = (select auth.uid())) = 'admin');
create policy "Admin can update match_stats" on public.match_stats for update to authenticated
  using ((select role from public.profiles where id = (select auth.uid())) = 'admin');
create policy "Admin can insert payments" on public.payments for insert to authenticated
  with check ((select role from public.profiles where id = (select auth.uid())) = 'admin');
create policy "Admin can update payments" on public.payments for update to authenticated
  using ((select role from public.profiles where id = (select auth.uid())) = 'admin');
create policy "Admin can insert photos" on public.photos for insert to authenticated
  with check ((select role from public.profiles where id = (select auth.uid())) = 'admin');
create policy "Admin can manage seasons" on public.seasons for all to authenticated
  using ((select role from public.profiles where id = (select auth.uid())) = 'admin')
  with check ((select role from public.profiles where id = (select auth.uid())) = 'admin');

-- Cada usuario puede actualizar su propio perfil
create policy "Users can update own profile" on public.profiles for update to authenticated
  using ((select auth.uid()) = id);

-- =============================================
-- STORAGE (para fotos)
-- =============================================
-- Ejecutar en Supabase > Storage > New bucket
-- Nombre: photos
-- Public: true

-- =============================================
-- DATOS DE EJEMPLO (opcional, para testear)
-- =============================================
-- Primero crear un usuario admin en Authentication,
-- luego ejecutar esto reemplazando el UUID:

-- update public.profiles set role = 'admin', name = 'Admin' where id = 'TU-UUID-AQUI';

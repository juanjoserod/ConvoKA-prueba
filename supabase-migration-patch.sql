-- ============================================================
-- PATCH MIGRATION — run this in Supabase SQL Editor
-- Safe to run multiple times (idempotent)
-- ============================================================

-- 1. Fix match_stats_admin_all policy (already exists error)
DROP POLICY IF EXISTS "match_stats_admin_all" ON public.match_stats;
DROP POLICY IF EXISTS "match_stats_write_admin" ON public.match_stats;
DROP POLICY IF EXISTS "match_stats_read_authenticated" ON public.match_stats;

CREATE POLICY "match_stats_admin_all" ON public.match_stats
  FOR ALL
  USING (
    auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin')
  )
  WITH CHECK (
    auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin')
  );

CREATE POLICY "match_stats_read_authenticated" ON public.match_stats
  FOR SELECT
  USING (auth.role() = 'authenticated');

-- 2. Add fichaje_pago to profiles (tracks if player paid their club registration)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS fichaje_pago boolean DEFAULT false;

-- 3. Add sort_order to photos (for gallery reordering)
ALTER TABLE public.photos
  ADD COLUMN IF NOT EXISTS sort_order integer DEFAULT 0;

-- Update existing photos to have sequential sort_order based on upload date
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.photos WHERE sort_order = 0 LIMIT 1
  ) THEN
    WITH ranked AS (
      SELECT id, ROW_NUMBER() OVER (ORDER BY uploaded_at ASC) - 1 AS rn
      FROM public.photos
    )
    UPDATE public.photos p
    SET sort_order = r.rn
    FROM ranked r
    WHERE p.id = r.id AND p.sort_order = 0;
  END IF;
END $$;

-- 4. Add tournament column to matches if missing
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS tournament text;

-- 4b. Add opponent_logo column to matches (stores LigaPro shield URL)
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS opponent_logo text;

-- 5. RLS: allow all authenticated users to read photos
DROP POLICY IF EXISTS "photos_read_authenticated" ON public.photos;
CREATE POLICY "photos_read_authenticated" ON public.photos
  FOR SELECT USING (auth.role() = 'authenticated');

-- 6. RLS: admin can write photos
DROP POLICY IF EXISTS "photos_admin_all" ON public.photos;
CREATE POLICY "photos_admin_all" ON public.photos
  FOR ALL
  USING (
    auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin')
  )
  WITH CHECK (
    auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin')
  );

-- 7. Photo to player associations (from jersey number detection)
CREATE TABLE IF NOT EXISTS public.photo_players (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  photo_id   uuid REFERENCES public.photos(id) ON DELETE CASCADE,
  player_id  uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  detected_dorsal integer,
  detection_method text CHECK (detection_method IN ('manual', 'face', 'dorsal')),
  created_at timestamptz DEFAULT now(),
  UNIQUE(photo_id, player_id)
);

ALTER TABLE public.photo_players
  ADD COLUMN IF NOT EXISTS detection_method text CHECK (detection_method IN ('manual', 'face', 'dorsal'));

-- RLS
ALTER TABLE public.photo_players ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "photo_players_read" ON public.photo_players;
DROP POLICY IF EXISTS "photo_players_admin_write" ON public.photo_players;
CREATE POLICY "photo_players_read" ON public.photo_players FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "photo_players_admin_write" ON public.photo_players FOR ALL
  USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin'))
  WITH CHECK (auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'admin'));

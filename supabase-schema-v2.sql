-- =============================================================================
-- Club Platform – Supabase Migration v2
-- Second migration file for the Club Platform Next.js/Supabase app.
-- Run this after supabase-schema-v1.sql (or the initial schema setup).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. UPDATE MATCH DATES
--    Reassign existing matches to consecutive Mondays starting 2026-03-30,
--    ordered by their current date so the sequence is preserved.
-- -----------------------------------------------------------------------------
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY date) AS rn
  FROM public.matches
)
UPDATE public.matches
SET date = CASE
  WHEN r.rn = 1 THEN '2026-03-30'::date
  WHEN r.rn = 2 THEN '2026-04-06'::date
  WHEN r.rn = 3 THEN '2026-04-13'::date
  WHEN r.rn = 4 THEN '2026-04-20'::date
  WHEN r.rn = 5 THEN '2026-04-27'::date
  ELSE date
END
FROM ranked r
WHERE public.matches.id = r.id;


-- -----------------------------------------------------------------------------
-- 2. ADD COLUMNS TO matches TABLE
--    drive_folder_url – link to the Google Drive folder for match media.
--    notes            – free-text notes about the match.
-- -----------------------------------------------------------------------------
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS drive_folder_url text;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS notes text;


-- -----------------------------------------------------------------------------
-- 3. UPDATE payments TABLE
--    payment_type – categorises what the payment covers:
--                   'cuota_mensual' (default), 'partido', 'formulario', 'otro'
--    rival        – name of the opposing team (relevant for 'partido' payments).
--    match_id     – optional FK linking a payment to a specific match.
--    notes        – free-text notes about the payment.
-- -----------------------------------------------------------------------------
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS payment_type text DEFAULT 'cuota_mensual';
-- Allowed payment_type values: 'cuota_mensual', 'partido', 'formulario', 'otro'

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS rival text;

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS match_id uuid REFERENCES public.matches(id) ON DELETE SET NULL;

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS notes text;


-- -----------------------------------------------------------------------------
-- 4. CREATE news TABLE
--    Stores club news/announcements displayed on the app.
--    Fields:
--      title        – headline (required).
--      content      – body text of the article.
--      badge        – short label shown on the card (e.g. 'Club', 'Partido').
--      image_url    – optional header image.
--      published_at – when the article goes live (defaults to now()).
--      created_by   – FK to the admin profile that authored the article.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.news (
  id           uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  title        text        NOT NULL,
  content      text,
  badge        text        DEFAULT 'Club',
  image_url    text,
  published_at timestamptz DEFAULT now(),
  created_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at   timestamptz DEFAULT now(),
  updated_at   timestamptz DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.news ENABLE ROW LEVEL SECURITY;

-- Anyone (authenticated or anonymous) can read news
CREATE POLICY "news_select_all" ON public.news
  FOR SELECT USING (true);

-- Only admins can insert news
CREATE POLICY "news_insert_admin" ON public.news
  FOR INSERT WITH CHECK (
    (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) = 'admin'
  );

-- Only admins can update news
CREATE POLICY "news_update_admin" ON public.news
  FOR UPDATE USING (
    (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) = 'admin'
  );

-- Only admins can delete news
CREATE POLICY "news_delete_admin" ON public.news
  FOR DELETE USING (
    (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) = 'admin'
  );


-- -----------------------------------------------------------------------------
-- 5. FIX RLS POLICY FOR match_stats
--    Replace any existing write policy so admins have full access (ALL operations)
--    on the match_stats table.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "match_stats_write_admin" ON public.match_stats;

CREATE POLICY "match_stats_write_admin" ON public.match_stats
  FOR ALL USING (
    (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) = 'admin'
  );

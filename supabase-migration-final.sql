-- ============================================================
-- Club Platform – Migración Final
-- Ejecutar UNA VEZ en Supabase → SQL Editor
-- Todas las sentencias son idempotentes (IF NOT EXISTS / IF EXISTS)
-- ============================================================

-- ── 1. matches: columnas adicionales ──────────────────────────
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS tournament       text;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS time             text;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS drive_folder_url text;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS notes            text;

-- ── 2. payments: columnas adicionales ─────────────────────────
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS payment_type text DEFAULT 'cuota_mensual';
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS rival         text;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS match_id      uuid REFERENCES public.matches(id) ON DELETE SET NULL;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS notes         text;

-- ── 3. profiles: columnas de jugador ──────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS nickname          text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS position          text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS dorsal            int;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS birth_date        date;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS height_cm         int;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS weight_kg         numeric;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mutualista        text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone             text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS emergency_contact text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS emergency_phone   text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS jersey_size       text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS dominant_foot     text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS notes             text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS photo_url         text;

-- ── 4. news: tabla completa ───────────────────────────────────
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
ALTER TABLE public.news ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='news' AND policyname='news_select_all') THEN
    CREATE POLICY "news_select_all" ON public.news FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='news' AND policyname='news_insert_admin') THEN
    CREATE POLICY "news_insert_admin" ON public.news FOR INSERT WITH CHECK (
      (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) = 'admin'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='news' AND policyname='news_update_admin') THEN
    CREATE POLICY "news_update_admin" ON public.news FOR UPDATE USING (
      (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) = 'admin'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='news' AND policyname='news_delete_admin') THEN
    CREATE POLICY "news_delete_admin" ON public.news FOR DELETE USING (
      (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) = 'admin'
    );
  END IF;
END $$;

-- ── 5. photos: crear tabla si no existe ───────────────────────
CREATE TABLE IF NOT EXISTS public.photos (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  url         text        NOT NULL,
  caption     text,
  match_id    uuid        REFERENCES public.matches(id) ON DELETE SET NULL,
  uploaded_at timestamptz DEFAULT now(),
  created_at  timestamptz DEFAULT now()
);

-- Agregar columnas que pueden faltar
ALTER TABLE public.photos ADD COLUMN IF NOT EXISTS category    text DEFAULT 'partido';
ALTER TABLE public.photos ADD COLUMN IF NOT EXISTS uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

-- RLS para photos
ALTER TABLE public.photos ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='photos' AND policyname='photos_select_all') THEN
    CREATE POLICY "photos_select_all" ON public.photos FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='photos' AND policyname='photos_insert_admin') THEN
    CREATE POLICY "photos_insert_admin" ON public.photos FOR INSERT WITH CHECK (
      (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) = 'admin'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='photos' AND policyname='photos_delete_admin') THEN
    CREATE POLICY "photos_delete_admin" ON public.photos FOR DELETE USING (
      (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) = 'admin'
    );
  END IF;
END $$;

-- ── 6. match_stats: política RLS completa para admin ──────────
DROP POLICY IF EXISTS "Admin can insert match_stats"  ON public.match_stats;
DROP POLICY IF EXISTS "Admin can update match_stats"  ON public.match_stats;
DROP POLICY IF EXISTS "match_stats_write_admin"       ON public.match_stats;
DROP POLICY IF EXISTS "match_stats_admin_all"         ON public.match_stats;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='match_stats' AND policyname='match_stats_select_all') THEN
    CREATE POLICY "match_stats_select_all" ON public.match_stats FOR SELECT USING (true);
  END IF;
END $$;

CREATE POLICY "match_stats_admin_all" ON public.match_stats
  FOR ALL USING (
    (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) = 'admin'
  );

-- ── 7. Verificación final ──────────────────────────────────────
-- Ejecutá esto para confirmar que todo quedó bien:
-- SELECT column_name FROM information_schema.columns WHERE table_name = 'matches' ORDER BY column_name;
-- SELECT column_name FROM information_schema.columns WHERE table_name = 'payments' ORDER BY column_name;
-- SELECT column_name FROM information_schema.columns WHERE table_name = 'photos' ORDER BY column_name;
-- SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'news';

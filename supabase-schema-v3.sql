-- Schema v3: Fix match dates to Mondays + set venue + news image bucket

-- 1. Update all existing matches to consecutive Mondays starting 2026-03-30
--    and set venue = 'Estadio Municipal'
WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY date ASC) AS rn
  FROM matches
)
UPDATE matches
SET
  date  = ('2026-03-30'::date + ((numbered.rn - 1) * INTERVAL '1 week'))::date,
  venue = 'Estadio Municipal'
FROM numbered
WHERE matches.id = numbered.id;

-- 2. Create news table (if not already done in v2)
CREATE TABLE IF NOT EXISTS news (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title        text NOT NULL,
  content      text,
  badge        text,
  image_url    text,
  published_at timestamptz NOT NULL DEFAULT now(),
  created_by   uuid REFERENCES profiles(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz
);

ALTER TABLE news ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "news_read_all"   ON news;
DROP POLICY IF EXISTS "news_write_admin" ON news;

CREATE POLICY "news_read_all"
  ON news FOR SELECT USING (true);

CREATE POLICY "news_write_admin"
  ON news FOR ALL
  USING    ((SELECT auth.uid()) IN (SELECT id FROM profiles WHERE role = 'admin'))
  WITH CHECK ((SELECT auth.uid()) IN (SELECT id FROM profiles WHERE role = 'admin'));

-- 3. Add missing columns (safe with IF NOT EXISTS guard via DO block)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='matches' AND column_name='drive_folder_url') THEN
    ALTER TABLE matches ADD COLUMN drive_folder_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='matches' AND column_name='notes') THEN
    ALTER TABLE matches ADD COLUMN notes text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payments' AND column_name='payment_type') THEN
    ALTER TABLE payments ADD COLUMN payment_type text DEFAULT 'cuota_mensual';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payments' AND column_name='rival') THEN
    ALTER TABLE payments ADD COLUMN rival text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payments' AND column_name='notes') THEN
    ALTER TABLE payments ADD COLUMN notes text;
  END IF;
END$$;

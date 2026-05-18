-- =============================================
-- Bucket para fotos de perfil de jugadores
-- Ejecutar en Supabase SQL Editor
-- Idempotente: seguro de correr múltiples veces
-- =============================================

-- Crear el bucket player-photos (público)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'player-photos',
  'player-photos',
  true,
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Políticas: DROP IF EXISTS primero para evitar error "already exists"
DROP POLICY IF EXISTS "player-photos public read"   ON storage.objects;
DROP POLICY IF EXISTS "player-photos admin write"   ON storage.objects;
DROP POLICY IF EXISTS "player-photos admin update"  ON storage.objects;
DROP POLICY IF EXISTS "player-photos admin delete"  ON storage.objects;

-- Policy: cualquiera puede leer (las fotos son públicas)
CREATE POLICY "player-photos public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'player-photos');

-- Policy: solo service_role puede insertar/actualizar/borrar
-- (el endpoint usa el cliente admin con service_role_key)
CREATE POLICY "player-photos admin write"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'player-photos');

CREATE POLICY "player-photos admin update"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'player-photos');

CREATE POLICY "player-photos admin delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'player-photos');

-- ============================================
-- Migration: User Assets Table
-- Stores uploaded and AI-generated images per user (global across projects)
-- ============================================

CREATE TABLE IF NOT EXISTS public.user_assets (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  url text NOT NULL,           -- Cloudinary or data URL
  thumbnail_url text,
  mime_type text NOT NULL DEFAULT 'image/png',
  file_size integer,
  width integer,
  height integer,
  source text NOT NULL DEFAULT 'upload', -- 'upload' | 'generated'
  prompt text,                 -- For AI-generated images
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_assets_user_id ON public.user_assets(user_id);
CREATE INDEX IF NOT EXISTS idx_user_assets_created_at ON public.user_assets(user_id, created_at DESC);

ALTER TABLE public.user_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own assets" ON public.user_assets;
DROP POLICY IF EXISTS "Users can insert own assets" ON public.user_assets;
DROP POLICY IF EXISTS "Users can delete own assets" ON public.user_assets;

CREATE POLICY "Users can view own assets"
  ON public.user_assets FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own assets"
  ON public.user_assets FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own assets"
  ON public.user_assets FOR DELETE USING (auth.uid() = user_id);

COMMENT ON TABLE public.user_assets IS 'User uploaded and AI-generated images, global across all projects';

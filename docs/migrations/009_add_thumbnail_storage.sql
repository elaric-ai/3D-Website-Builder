-- ============================================
-- Thumbnail Storage Table Migration
-- Adds thumbnail storage tracking for generated images
-- ============================================

-- Create thumbnail_storage table
CREATE TABLE IF NOT EXISTS public.thumbnail_storage (
  project_id VARCHAR(255) PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
  storage_key VARCHAR(500) NOT NULL,
  small_url TEXT NOT NULL,
  medium_url TEXT NOT NULL,
  large_url TEXT NOT NULL,
  original_url TEXT NOT NULL,
  file_sizes JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_thumbnail_storage_project_id ON public.thumbnail_storage(project_id);
CREATE INDEX IF NOT EXISTS idx_thumbnail_storage_created_at ON public.thumbnail_storage(created_at DESC);

-- Add comment for documentation
COMMENT ON TABLE public.thumbnail_storage IS 'Storage tracking for generated thumbnail images';
COMMENT ON COLUMN public.thumbnail_storage.storage_key IS 'Base storage key/path for the thumbnail files';
COMMENT ON COLUMN public.thumbnail_storage.file_sizes IS 'JSON object containing file sizes for each thumbnail variant';

-- Create trigger for updated_at
CREATE TRIGGER update_thumbnail_storage_updated_at
  BEFORE UPDATE ON public.thumbnail_storage
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Enable RLS for multi-tenancy
ALTER TABLE public.thumbnail_storage ENABLE ROW LEVEL SECURITY;

-- RLS policies - users can only see storage records for their own projects
CREATE POLICY thumbnail_storage_select_own ON public.thumbnail_storage
  FOR SELECT USING (
    project_id IN (
      SELECT id FROM public.projects WHERE user_id = auth.uid()
    )
  );

CREATE POLICY thumbnail_storage_insert_own ON public.thumbnail_storage
  FOR INSERT WITH CHECK (
    project_id IN (
      SELECT id FROM public.projects WHERE user_id = auth.uid()
    )
  );

CREATE POLICY thumbnail_storage_update_own ON public.thumbnail_storage
  FOR UPDATE USING (
    project_id IN (
      SELECT id FROM public.projects WHERE user_id = auth.uid()
    )
  );

CREATE POLICY thumbnail_storage_delete_own ON public.thumbnail_storage
  FOR DELETE USING (
    project_id IN (
      SELECT id FROM public.projects WHERE user_id = auth.uid()
    )
  );
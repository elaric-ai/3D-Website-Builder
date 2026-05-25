-- ============================================
-- Thumbnail Jobs Table Migration
-- Adds thumbnail job tracking for background processing
-- ============================================

-- Create thumbnail_jobs table
CREATE TABLE IF NOT EXISTS public.thumbnail_jobs (
  id VARCHAR(255) PRIMARY KEY,
  project_id VARCHAR(255) NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  preview_url TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  attempts INTEGER DEFAULT 0,
  max_attempts INTEGER DEFAULT 3,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  metadata JSONB
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_thumbnail_jobs_status ON public.thumbnail_jobs(status);
CREATE INDEX IF NOT EXISTS idx_thumbnail_jobs_project_id ON public.thumbnail_jobs(project_id);
CREATE INDEX IF NOT EXISTS idx_thumbnail_jobs_created_at ON public.thumbnail_jobs(created_at DESC);

-- Add comment for documentation
COMMENT ON TABLE public.thumbnail_jobs IS 'Background job tracking for thumbnail generation';
COMMENT ON COLUMN public.thumbnail_jobs.attempts IS 'Number of processing attempts made';
COMMENT ON COLUMN public.thumbnail_jobs.max_attempts IS 'Maximum number of retry attempts allowed';
COMMENT ON COLUMN public.thumbnail_jobs.metadata IS 'Additional job metadata and configuration';

-- Enable RLS for multi-tenancy
ALTER TABLE public.thumbnail_jobs ENABLE ROW LEVEL SECURITY;

-- RLS policies - users can only see jobs for their own projects
CREATE POLICY thumbnail_jobs_select_own ON public.thumbnail_jobs
  FOR SELECT USING (
    project_id IN (
      SELECT id FROM public.projects WHERE user_id = auth.uid()
    )
  );

CREATE POLICY thumbnail_jobs_insert_own ON public.thumbnail_jobs
  FOR INSERT WITH CHECK (
    project_id IN (
      SELECT id FROM public.projects WHERE user_id = auth.uid()
    )
  );

CREATE POLICY thumbnail_jobs_update_own ON public.thumbnail_jobs
  FOR UPDATE USING (
    project_id IN (
      SELECT id FROM public.projects WHERE user_id = auth.uid()
    )
  );

CREATE POLICY thumbnail_jobs_delete_own ON public.thumbnail_jobs
  FOR DELETE USING (
    project_id IN (
      SELECT id FROM public.projects WHERE user_id = auth.uid()
    )
  );
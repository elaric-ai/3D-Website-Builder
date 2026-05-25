-- ============================================
-- Extend Projects Table for Thumbnails
-- Adds thumbnail tracking fields to projects table
-- ============================================

-- Add thumbnail status tracking columns to projects table
DO $ 
BEGIN
  -- Add thumbnail_status column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'projects' AND column_name = 'thumbnail_status'
  ) THEN
    ALTER TABLE public.projects ADD COLUMN thumbnail_status VARCHAR(20) DEFAULT 'pending' 
    CHECK (thumbnail_status IN ('pending', 'processing', 'completed', 'failed'));
  END IF;

  -- Add thumbnail_generated_at column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'projects' AND column_name = 'thumbnail_generated_at'
  ) THEN
    ALTER TABLE public.projects ADD COLUMN thumbnail_generated_at TIMESTAMPTZ;
  END IF;

  -- Add thumbnail_job_id column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'projects' AND column_name = 'thumbnail_job_id'
  ) THEN
    ALTER TABLE public.projects ADD COLUMN thumbnail_job_id VARCHAR(255);
  END IF;
END $;

-- Create indexes for performance
DO $ 
BEGIN
  -- Index for thumbnail status queries
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'idx_projects_thumbnail_status'
  ) THEN
    CREATE INDEX idx_projects_thumbnail_status ON public.projects(thumbnail_status);
  END IF;

  -- Index for thumbnail generation date queries
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'idx_projects_thumbnail_generated_at'
  ) THEN
    CREATE INDEX idx_projects_thumbnail_generated_at ON public.projects(thumbnail_generated_at DESC);
  END IF;

  -- Index for job ID lookups
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'idx_projects_thumbnail_job_id'
  ) THEN
    CREATE INDEX idx_projects_thumbnail_job_id ON public.projects(thumbnail_job_id);
  END IF;
END $;

-- Add comments for documentation
COMMENT ON COLUMN public.projects.thumbnail_status IS 'Current status of thumbnail generation for this project';
COMMENT ON COLUMN public.projects.thumbnail_generated_at IS 'Timestamp when the thumbnail was last generated';
COMMENT ON COLUMN public.projects.thumbnail_job_id IS 'ID of the current or last thumbnail generation job';

-- Update existing projects to have pending thumbnail status
UPDATE public.projects 
SET thumbnail_status = 'pending' 
WHERE thumbnail_status IS NULL;
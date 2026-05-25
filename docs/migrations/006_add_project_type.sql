-- ============================================
-- Migration 006: Add Project Type Column
-- Adds project_type column to projects table for categorizing projects
-- ============================================

-- Add project_type column with CHECK constraint
ALTER TABLE public.projects 
ADD COLUMN project_type text 
CHECK (project_type IN ('ecommerce', 'custom'));

-- Add index for faster filtering by project type
CREATE INDEX IF NOT EXISTS idx_projects_project_type 
ON public.projects(project_type);

-- Add comment for documentation
COMMENT ON COLUMN public.projects.project_type IS 
'Project category: ecommerce for online stores, custom for general websites. NULL means not yet selected.';

-- Verify migration
DO $
BEGIN
  -- Check if column exists
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'projects' 
    AND column_name = 'project_type'
  ) THEN
    RAISE EXCEPTION 'Migration failed: project_type column not created';
  END IF;
  
  -- Check if index exists
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE schemaname = 'public' 
    AND tablename = 'projects' 
    AND indexname = 'idx_projects_project_type'
  ) THEN
    RAISE EXCEPTION 'Migration failed: idx_projects_project_type index not created';
  END IF;
  
  RAISE NOTICE 'Migration 006 completed successfully';
END;
$;

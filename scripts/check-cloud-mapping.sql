-- Check if cloud_project_id column exists
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'projects' 
  AND table_schema = 'public'
  AND column_name = 'cloud_project_id';

-- If the above returns no rows, the column doesn't exist
-- Run this to add it:

-- Add cloud_project_id column to projects table
ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS cloud_project_id uuid UNIQUE;

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_projects_cloud_project_id 
ON public.projects(cloud_project_id);

-- Add comment for documentation
COMMENT ON COLUMN public.projects.cloud_project_id IS 'UUID of the Supabase cloud project created for this Bolt project (one-to-one mapping)';

-- Verify the column was added
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'projects' 
  AND table_schema = 'public'
ORDER BY ordinal_position;
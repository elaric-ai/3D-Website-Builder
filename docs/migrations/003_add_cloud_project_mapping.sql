-- ============================================
-- Migration: Add Cloud Project Mapping
-- Maps Bolt projects to Supabase cloud projects (one-to-one)
-- ============================================

-- Add cloud_project_id column to projects table
-- This stores the Supabase project ID that was created for this Bolt project
ALTER TABLE public.projects 
ADD COLUMN IF NOT EXISTS cloud_project_id uuid UNIQUE;

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_projects_cloud_project_id 
ON public.projects(cloud_project_id);

-- Add comment for documentation
COMMENT ON COLUMN public.projects.cloud_project_id IS 'UUID of the Supabase cloud project created for this Bolt project (one-to-one mapping)';

-- ============================================
-- Function: Get or Create Cloud Project
-- Returns existing cloud project ID or creates a new one
-- ============================================
CREATE OR REPLACE FUNCTION get_or_create_cloud_project(
  p_bolt_project_id uuid,
  p_project_name text DEFAULT NULL
)
RETURNS uuid AS $$
DECLARE
  v_cloud_project_id uuid;
  v_project_name text;
BEGIN
  -- Check if cloud project already exists for this Bolt project
  SELECT cloud_project_id INTO v_cloud_project_id
  FROM public.projects
  WHERE id = p_bolt_project_id;
  
  -- If cloud project exists, return it
  IF v_cloud_project_id IS NOT NULL THEN
    RETURN v_cloud_project_id;
  END IF;
  
  -- Otherwise, create a new cloud project
  v_cloud_project_id := uuid_generate_v4();
  
  -- Get project name if not provided
  IF p_project_name IS NULL THEN
    SELECT name INTO v_project_name
    FROM public.projects
    WHERE id = p_bolt_project_id;
  ELSE
    v_project_name := p_project_name;
  END IF;
  
  -- Insert into projects table (this creates the cloud project record)
  INSERT INTO public.projects (id, user_id, name, cloud_mode)
  SELECT v_cloud_project_id, user_id, v_project_name || ' (Cloud)', 'default'
  FROM public.projects
  WHERE id = p_bolt_project_id;
  
  -- Update the Bolt project with the cloud project ID
  UPDATE public.projects
  SET cloud_project_id = v_cloud_project_id
  WHERE id = p_bolt_project_id;
  
  -- Create the project schema
  PERFORM create_project_schema(v_cloud_project_id);
  
  RETURN v_cloud_project_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- Function: Get Cloud Project ID
-- Simple lookup function
-- ============================================
CREATE OR REPLACE FUNCTION get_cloud_project_id(p_bolt_project_id uuid)
RETURNS uuid AS $$
DECLARE
  v_cloud_project_id uuid;
BEGIN
  SELECT cloud_project_id INTO v_cloud_project_id
  FROM public.projects
  WHERE id = p_bolt_project_id;
  
  RETURN v_cloud_project_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- Example Usage:
-- ============================================
-- Get or create cloud project for a Bolt project:
-- SELECT get_or_create_cloud_project('bolt-project-uuid-here', 'My App');
--
-- Just get existing cloud project ID:
-- SELECT get_cloud_project_id('bolt-project-uuid-here');

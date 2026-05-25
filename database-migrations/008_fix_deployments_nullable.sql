-- Fix deployments table to make vercel fields nullable
-- This allows deployments from other platforms (Netlify, Render) to work
-- Run date: 2026-05-01

ALTER TABLE public.deployments 
  ALTER COLUMN vercel_deployment_id DROP NOT NULL,
  ALTER COLUMN vercel_project_name DROP NOT NULL,
  ALTER COLUMN deployment_id DROP NOT NULL;

-- Add index for faster lookups by project_name (used for Bolt projects)
CREATE INDEX IF NOT EXISTS idx_deployments_project_name ON public.deployments(project_name);

-- Add index for faster lookups by platform
CREATE INDEX IF NOT EXISTS idx_deployments_platform ON public.deployments(platform);

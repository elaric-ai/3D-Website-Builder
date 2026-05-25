-- Migration: Add Vercel deployment columns
-- Date: 2026-03-08
-- Description: Adds columns for Vercel deployments and platform tracking

-- Add Vercel-specific columns
ALTER TABLE deployments 
ADD COLUMN IF NOT EXISTS vercel_deployment_id TEXT,
ADD COLUMN IF NOT EXISTS vercel_project_name TEXT,
ADD COLUMN IF NOT EXISTS platform TEXT DEFAULT 'netlify';

-- Create index for platform filtering
CREATE INDEX IF NOT EXISTS idx_deployments_platform ON deployments(platform);

-- Add comment
COMMENT ON COLUMN deployments.platform IS 'Deployment platform: netlify, vercel, or render';
COMMENT ON COLUMN deployments.vercel_deployment_id IS 'Vercel deployment ID';
COMMENT ON COLUMN deployments.vercel_project_name IS 'Vercel project name';

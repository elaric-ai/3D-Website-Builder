-- Migration: Fix deployment_type constraint to include serverless
-- Description: Update check constraint to allow 'static', 'backend', and 'serverless'

-- Drop the old constraint
ALTER TABLE deployments 
DROP CONSTRAINT IF EXISTS deployments_deployment_type_check;

-- Add new constraint with all three types
ALTER TABLE deployments 
ADD CONSTRAINT deployments_deployment_type_check 
CHECK (deployment_type IN ('static', 'backend', 'serverless'));

-- Update comment
COMMENT ON COLUMN deployments.deployment_type IS 'Type of deployment: static (Netlify), serverless (Vercel), or backend (Render)';

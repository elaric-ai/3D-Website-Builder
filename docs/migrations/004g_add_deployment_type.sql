-- Migration: Add deployment_type column
-- Date: 2026-03-14
-- Description: Adds deployment_type column to track static/backend/serverless deployments

-- Add deployment_type column
ALTER TABLE deployments 
ADD COLUMN IF NOT EXISTS deployment_type TEXT DEFAULT 'static';

-- Create index for deployment type filtering
CREATE INDEX IF NOT EXISTS idx_deployments_deployment_type ON deployments(deployment_type);

-- Add comment
COMMENT ON COLUMN deployments.deployment_type IS 'Deployment type: static, backend, or serverless';

-- Update existing deployments based on platform
UPDATE deployments 
SET deployment_type = CASE 
  WHEN platform = 'vercel' THEN 'serverless'
  WHEN platform = 'render' THEN 'backend'
  ELSE 'static'
END
WHERE deployment_type = 'static';

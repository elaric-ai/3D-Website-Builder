-- Migration: Add backend deployment columns
-- Description: Add columns for GitHub + Render backend deployments

-- Add deployment type column
ALTER TABLE deployments 
ADD COLUMN IF NOT EXISTS deployment_type TEXT DEFAULT 'static' CHECK (deployment_type IN ('static', 'backend'));

-- Add GitHub repository columns
ALTER TABLE deployments 
ADD COLUMN IF NOT EXISTS github_repo_url TEXT,
ADD COLUMN IF NOT EXISTS github_repo_name TEXT;

-- Add Render service columns
ALTER TABLE deployments 
ADD COLUMN IF NOT EXISTS render_service_id TEXT,
ADD COLUMN IF NOT EXISTS render_service_url TEXT;

-- Add indexes for new columns
CREATE INDEX IF NOT EXISTS idx_deployments_deployment_type ON deployments(deployment_type);
CREATE INDEX IF NOT EXISTS idx_deployments_render_service_id ON deployments(render_service_id);

-- Comments
COMMENT ON COLUMN deployments.deployment_type IS 'Type of deployment: static (Netlify/Cloudflare) or backend (Render)';
COMMENT ON COLUMN deployments.github_repo_url IS 'GitHub repository URL for backend deployments';
COMMENT ON COLUMN deployments.github_repo_name IS 'GitHub repository name';
COMMENT ON COLUMN deployments.render_service_id IS 'Render service ID for backend deployments';
COMMENT ON COLUMN deployments.render_service_url IS 'Render service URL (deployed app URL)';

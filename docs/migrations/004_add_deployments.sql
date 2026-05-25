-- Migration: Add deployments tracking
-- Description: Track user app deployments to Cloudflare Pages

-- Drop existing tables if they exist (for clean migration)
DROP TABLE IF EXISTS deployment_history CASCADE;
DROP TABLE IF EXISTS deployments CASCADE;

-- Deployments table
CREATE TABLE deployments (
  id UUID DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  
  -- Deployment info
  deployment_id TEXT NOT NULL,
  project_name TEXT NOT NULL,
  url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'deploying', -- 'deploying', 'success', 'failed'
  
  -- Cloudflare details
  cloudflare_project_id TEXT,
  cloudflare_deployment_id TEXT,
  
  -- Netlify details
  netlify_site_id TEXT,
  netlify_deployment_id TEXT,
  
  custom_domain TEXT,
  
  -- Metadata
  environment_variables JSONB,
  build_logs TEXT,
  error_message TEXT,
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  deployed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Primary key constraint
  CONSTRAINT deployments_pkey PRIMARY KEY (id)
);

-- Indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_deployments_user_id ON deployments(user_id);
CREATE INDEX IF NOT EXISTS idx_deployments_project_id ON deployments(project_id);
CREATE INDEX IF NOT EXISTS idx_deployments_status ON deployments(status);
CREATE INDEX IF NOT EXISTS idx_deployments_created_at ON deployments(created_at DESC);

-- Deployment history (for tracking updates/redeployments)
CREATE TABLE deployment_history (
  id UUID DEFAULT gen_random_uuid(),
  deployment_id UUID NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
  
  version INTEGER NOT NULL,
  url TEXT NOT NULL,
  status TEXT NOT NULL,
  cloudflare_deployment_id TEXT,
  deployed_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Primary key constraint
  CONSTRAINT deployment_history_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_deployment_history_deployment_id ON deployment_history(deployment_id);
CREATE INDEX IF NOT EXISTS idx_deployment_history_deployed_at ON deployment_history(deployed_at DESC);

-- Enable RLS
ALTER TABLE deployments ENABLE ROW LEVEL SECURITY;
ALTER TABLE deployment_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies for deployments
CREATE POLICY "Users can view their own deployments"
  ON deployments FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own deployments"
  ON deployments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own deployments"
  ON deployments FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own deployments"
  ON deployments FOR DELETE
  USING (auth.uid() = user_id);

-- RLS Policies for deployment_history
CREATE POLICY "Users can view their deployment history"
  ON deployment_history FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM deployments
      WHERE deployments.id = deployment_history.deployment_id
      AND deployments.user_id = auth.uid()
    )
  );

CREATE POLICY "System can insert deployment history"
  ON deployment_history FOR INSERT
  WITH CHECK (true); -- Allow system to insert

-- Comments
COMMENT ON TABLE deployments IS 'Tracks user app deployments to Cloudflare Pages';
COMMENT ON TABLE deployment_history IS 'Tracks deployment history and updates';
COMMENT ON COLUMN deployments.status IS 'Deployment status: deploying, success, failed';
COMMENT ON COLUMN deployments.environment_variables IS 'Environment variables injected during deployment (e.g., VITE_PROJECT_ID)';

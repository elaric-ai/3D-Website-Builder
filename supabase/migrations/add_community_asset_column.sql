-- Add is_community_asset column to existing templates table
ALTER TABLE templates ADD COLUMN IF NOT EXISTS is_community_asset BOOLEAN DEFAULT FALSE;

-- Create index for community assets
CREATE INDEX IF NOT EXISTS idx_templates_is_community_asset ON templates(is_community_asset);

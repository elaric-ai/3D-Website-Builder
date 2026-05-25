-- Create templates table for admin template management
CREATE TABLE IF NOT EXISTS templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  prompt TEXT NOT NULL,
  thumbnail_url TEXT,
  is_premium BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  is_community_asset BOOLEAN DEFAULT FALSE,
  view_count INTEGER DEFAULT 0,
  copy_count INTEGER DEFAULT 0,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_templates_category ON templates(category);
CREATE INDEX IF NOT EXISTS idx_templates_is_active ON templates(is_active);
CREATE INDEX IF NOT EXISTS idx_templates_is_premium ON templates(is_premium);
CREATE INDEX IF NOT EXISTS idx_templates_is_community_asset ON templates(is_community_asset);
CREATE INDEX IF NOT EXISTS idx_templates_created_by ON templates(created_by);

-- Enable RLS (Row Level Security)
ALTER TABLE templates ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can view active templates
CREATE POLICY "Anyone can view active templates"
  ON templates FOR SELECT
  USING (is_active = TRUE);

-- Policy: Admins can view all templates
CREATE POLICY "Admins can view all templates"
  ON templates FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM users WHERE users.id = auth.uid() AND users.is_admin = TRUE
    )
  );

-- Policy: Only admins can insert templates
CREATE POLICY "Only admins can insert templates"
  ON templates FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM users WHERE users.id = auth.uid() AND users.is_admin = TRUE
    )
  );

-- Policy: Only admins can update templates
CREATE POLICY "Only admins can update templates"
  ON templates FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM users WHERE users.id = auth.uid() AND users.is_admin = TRUE
    )
  );

-- Policy: Only admins can delete templates
CREATE POLICY "Only admins can delete templates"
  ON templates FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM users WHERE users.id = auth.uid() AND users.is_admin = TRUE
    )
  );

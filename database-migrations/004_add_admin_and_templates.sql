-- ============================================
-- Migration: Add Admin Role and Templates System
-- ============================================

-- Add is_admin field to users table
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS is_admin boolean DEFAULT false;

-- Add index for admin lookups
CREATE INDEX IF NOT EXISTS idx_users_is_admin ON public.users(is_admin) WHERE is_admin = true;

-- ============================================
-- TEMPLATES TABLE
-- Stores website templates with prompts and metadata
-- ============================================
CREATE TABLE IF NOT EXISTS public.templates (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  title text NOT NULL,
  category text NOT NULL,
  description text,
  prompt text NOT NULL,
  thumbnail_url text NOT NULL,
  is_premium boolean DEFAULT false,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  is_active boolean DEFAULT true,
  view_count int DEFAULT 0,
  copy_count int DEFAULT 0
);

-- Indexes for templates
CREATE INDEX IF NOT EXISTS idx_templates_category ON public.templates(category);
CREATE INDEX IF NOT EXISTS idx_templates_premium ON public.templates(is_premium);
CREATE INDEX IF NOT EXISTS idx_templates_active ON public.templates(is_active);
CREATE INDEX IF NOT EXISTS idx_templates_created_at ON public.templates(created_at DESC);

-- ============================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================

-- Enable RLS on templates table
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can view active templates
CREATE POLICY "Anyone can view active templates"
  ON public.templates
  FOR SELECT
  USING (is_active = true);

-- Policy: Only admins can insert templates
CREATE POLICY "Admins can insert templates"
  ON public.templates
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
      AND users.is_admin = true
    )
  );

-- Policy: Only admins can update templates
CREATE POLICY "Admins can update templates"
  ON public.templates
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
      AND users.is_admin = true
    )
  );

-- Policy: Only admins can delete templates
CREATE POLICY "Admins can delete templates"
  ON public.templates
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
      AND users.is_admin = true
    )
  );

-- ============================================
-- FUNCTIONS
-- ============================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to auto-update updated_at
CREATE TRIGGER update_templates_updated_at
  BEFORE UPDATE ON public.templates
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- COMMENTS
-- ============================================

COMMENT ON TABLE public.templates IS 'Website templates with prompts and metadata';
COMMENT ON COLUMN public.users.is_admin IS 'Whether the user has admin privileges';
COMMENT ON COLUMN public.templates.is_premium IS 'Whether the template requires a premium subscription';
COMMENT ON COLUMN public.templates.thumbnail_url IS 'Cloudinary URL for the template preview GIF';
COMMENT ON COLUMN public.templates.view_count IS 'Number of times the template was viewed';
COMMENT ON COLUMN public.templates.copy_count IS 'Number of times the template prompt was copied';

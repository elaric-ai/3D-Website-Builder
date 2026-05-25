-- Migration: Add Custom Domains Support
-- Description: Adds custom_domains table to track user custom domains for deployments

-- Custom domains table
CREATE TABLE IF NOT EXISTS custom_domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  deployment_id UUID NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
  domain_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, verified, failed, active
  platform TEXT NOT NULL, -- vercel, netlify, render
  
  -- Vercel-specific fields
  vercel_project_id TEXT,
  vercel_domain_id TEXT,
  
  -- DNS configuration
  dns_records JSONB, -- Array of DNS records to configure
  verification_record JSONB, -- TXT record for domain verification
  
  -- Status tracking
  verified BOOLEAN DEFAULT FALSE,
  misconfigured BOOLEAN DEFAULT FALSE,
  error_message TEXT,
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  verified_at TIMESTAMPTZ,
  
  -- Constraints
  UNIQUE(domain_name, deployment_id)
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_custom_domains_user_id ON custom_domains(user_id);
CREATE INDEX IF NOT EXISTS idx_custom_domains_deployment_id ON custom_domains(deployment_id);
CREATE INDEX IF NOT EXISTS idx_custom_domains_domain_name ON custom_domains(domain_name);
CREATE INDEX IF NOT EXISTS idx_custom_domains_status ON custom_domains(status);

-- Enable RLS
ALTER TABLE custom_domains ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view their own custom domains"
  ON custom_domains FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own custom domains"
  ON custom_domains FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own custom domains"
  ON custom_domains FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own custom domains"
  ON custom_domains FOR DELETE
  USING (auth.uid() = user_id);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_custom_domains_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at
CREATE TRIGGER update_custom_domains_updated_at
  BEFORE UPDATE ON custom_domains
  FOR EACH ROW
  EXECUTE FUNCTION update_custom_domains_updated_at();

-- Add custom_domain column to deployments table (optional, for quick reference)
ALTER TABLE deployments ADD COLUMN IF NOT EXISTS custom_domain TEXT;

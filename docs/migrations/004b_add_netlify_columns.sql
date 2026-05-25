-- Migration: Add Netlify columns to deployments table
-- Description: Support Netlify deployments alongside Cloudflare
-- Run this on: Platform DB (yecsascffcaqbwcdqdwo)

-- Add Netlify columns
ALTER TABLE deployments 
ADD COLUMN IF NOT EXISTS netlify_site_id TEXT,
ADD COLUMN IF NOT EXISTS netlify_deployment_id TEXT;

-- Add comment
COMMENT ON COLUMN deployments.netlify_site_id IS 'Netlify site ID (alternative to Cloudflare)';
COMMENT ON COLUMN deployments.netlify_deployment_id IS 'Netlify deployment ID (alternative to Cloudflare)';

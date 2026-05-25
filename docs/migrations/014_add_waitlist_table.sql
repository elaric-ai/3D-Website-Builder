-- Migration: Add waitlist_users table
-- Description: Store email addresses of users requesting early access

CREATE TABLE IF NOT EXISTS waitlist_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'pending', -- pending, invited, registered
  invited_at TIMESTAMPTZ,
  notes TEXT
);

-- Index for faster email lookups
CREATE INDEX IF NOT EXISTS idx_waitlist_users_email ON waitlist_users(email);
CREATE INDEX IF NOT EXISTS idx_waitlist_users_status ON waitlist_users(status);
CREATE INDEX IF NOT EXISTS idx_waitlist_users_created_at ON waitlist_users(created_at DESC);

-- Enable RLS
ALTER TABLE waitlist_users ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can insert (join waitlist)
CREATE POLICY "Anyone can join waitlist"
  ON waitlist_users
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Policy: Only authenticated users can view (for admin purposes)
CREATE POLICY "Authenticated users can view waitlist"
  ON waitlist_users
  FOR SELECT
  TO authenticated
  USING (true);

COMMENT ON TABLE waitlist_users IS 'Stores email addresses of users requesting early access to the platform';

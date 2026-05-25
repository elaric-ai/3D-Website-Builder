-- Run this in Supabase SQL Editor to create the waitlist table

CREATE TABLE IF NOT EXISTS waitlist_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'pending',
  invited_at TIMESTAMPTZ,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_waitlist_users_email ON waitlist_users(email);
CREATE INDEX IF NOT EXISTS idx_waitlist_users_status ON waitlist_users(status);
CREATE INDEX IF NOT EXISTS idx_waitlist_users_created_at ON waitlist_users(created_at DESC);

ALTER TABLE waitlist_users ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Anyone can join waitlist" ON waitlist_users;
DROP POLICY IF EXISTS "Authenticated users can view waitlist" ON waitlist_users;

-- Policy: Allow ANYONE (including anonymous) to insert
CREATE POLICY "Anyone can join waitlist"
  ON waitlist_users
  FOR INSERT
  WITH CHECK (true);

-- Policy: Only authenticated users can view (for admin purposes)
CREATE POLICY "Authenticated users can view waitlist"
  ON waitlist_users
  FOR SELECT
  TO authenticated
  USING (true);

COMMENT ON TABLE waitlist_users IS 'Stores email addresses of users requesting early access';

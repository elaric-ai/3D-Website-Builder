-- Fix RLS policies for waitlist_users table
-- This allows authenticated users to UPDATE waitlist records

-- Drop existing policies
DROP POLICY IF EXISTS "Anyone can join waitlist" ON waitlist_users;
DROP POLICY IF EXISTS "Authenticated users can view waitlist" ON waitlist_users;
DROP POLICY IF EXISTS "Authenticated users can update waitlist" ON waitlist_users;

-- Policy: Allow ANYONE (including anonymous) to insert
CREATE POLICY "Anyone can join waitlist"
  ON waitlist_users
  FOR INSERT
  WITH CHECK (true);

-- Policy: Authenticated users can view all records
CREATE POLICY "Authenticated users can view waitlist"
  ON waitlist_users
  FOR SELECT
  TO authenticated
  USING (true);

-- Policy: Authenticated users can update all records (for admin invitations)
CREATE POLICY "Authenticated users can update waitlist"
  ON waitlist_users
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Verify policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE tablename = 'waitlist_users';

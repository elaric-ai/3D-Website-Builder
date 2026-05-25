-- Add policy to allow anyone to UPDATE their verification status
-- This is needed for the verification endpoint to mark codes as verified

DROP POLICY IF EXISTS "Anyone can update verification status" ON waitlist_users;

CREATE POLICY "Anyone can update verification status"
  ON waitlist_users
  FOR UPDATE
  USING (verification_code IS NOT NULL)
  WITH CHECK (verification_code IS NOT NULL);

-- Verify all policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd
FROM pg_policies
WHERE tablename = 'waitlist_users'
ORDER BY cmd, policyname;

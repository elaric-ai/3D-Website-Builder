-- Add policy to allow anyone to SELECT by verification code
-- This is needed for the verification endpoint to work

DROP POLICY IF EXISTS "Anyone can verify code" ON waitlist_users;

CREATE POLICY "Anyone can verify code"
  ON waitlist_users
  FOR SELECT
  USING (verification_code IS NOT NULL);

-- Verify all policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd
FROM pg_policies
WHERE tablename = 'waitlist_users'
ORDER BY cmd, policyname;

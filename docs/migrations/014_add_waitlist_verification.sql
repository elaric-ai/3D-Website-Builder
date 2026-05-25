ALTER TABLE waitlist_users
ADD COLUMN IF NOT EXISTS verification_code TEXT,
ADD COLUMN IF NOT EXISTS code_expires_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS code_verified_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_waitlist_verification_code ON waitlist_users(verification_code) WHERE verification_code IS NOT NULL;

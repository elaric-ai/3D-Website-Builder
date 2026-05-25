-- Insert waitlist users with proper NULL handling for timestamps
-- Run this in Supabase SQL Editor

INSERT INTO waitlist_users (id, email, created_at, status, invited_at, notes, verification_code, code_expires_at, code_verified_at)
VALUES 
  -- Pending user (marked as invited with dummy code to satisfy NOT NULL constraint)
  ('34ead31e-f96e-41fe-a274-7875d8a9eca4', 'sumanksah729@gmail.com', '2026-04-09 18:53:52.859178+00', 'pending', '2026-04-09 18:53:52.859178+00', NULL, 'PENDING0', '2026-04-10 18:53:52.859178+00', NULL),
  
  -- Invited but not verified (mark as verified to allow sign-up)
  ('3686ddc4-2114-4a03-a576-276930bfb50f', 'asdsf@gmail.com', '2026-04-09 13:34:55.832989+00', 'verified', '2026-04-09 13:36:55.658+00', NULL, 'CGSC5JBC', '2026-04-10 13:36:55.658+00', '2026-04-09 13:36:55.658+00'),
  ('97c26115-8195-4023-94bd-6c8095d8058d', 'qweee@gmail.com', '2026-04-09 13:22:26.196227+00', 'verified', '2026-04-09 13:25:51.488+00', NULL, 'R6MWARNV', '2026-04-10 13:25:51.488+00', '2026-04-09 13:25:51.488+00'),
  
  -- Verified users
  ('5067fad4-f93b-4ed7-9225-45265e0b10db', 'abcdeftt@gmail.com', '2026-03-29 21:27:16.767578+00', 'verified', '2026-04-07 21:30:35.413+00', NULL, 'TM3PZTWP', '2026-04-08 21:30:35.412+00', '2026-04-07 21:32:00.798+00'),
  ('6dc226d4-31a5-42a7-9d1c-626c35d35a9a', 'soulful9819@gmail.com', '2026-04-07 20:54:16.46254+00', 'verified', '2026-04-07 22:02:37.687+00', NULL, 'QSFQPBP8', '2026-04-08 22:02:37.686+00', '2026-04-07 21:29:46.267+00'),
  ('a6a213f5-1405-4493-9b57-5ac775f74ecd', 'goplanarayana@gmail.com', '2026-04-09 13:39:54.315856+00', 'verified', '2026-04-09 13:39:58.898+00', NULL, 'W67285DY', '2026-04-10 13:39:58.898+00', '2026-04-09 13:40:16.814+00'),
  ('a795e947-e459-4d4e-a72c-142c1fe404e0', 'alokver19@gmail.com', '2026-04-09 17:19:26.458289+00', 'verified', '2026-04-09 17:23:40.591+00', NULL, 'FXJC9NXG', '2026-04-10 17:23:40.59+00', '2026-04-09 17:24:21.327+00'),
  ('c5b34bf5-570d-4e14-8c77-58c8f6e6a42c', 'abcdeft@gmail.com', '2026-03-29 21:25:32.966352+00', 'verified', '2026-04-07 21:30:44.105+00', NULL, 'J8STLS4G', '2026-04-08 21:30:44.104+00', '2026-04-07 21:34:02.566+00'),
  ('d73fc8c3-ff85-4973-bb48-8c6b0bd8c0be', 'okagivigneish@gmail.com', '2026-04-07 22:07:07.336543+00', 'verified', '2026-04-07 22:07:18.991+00', NULL, 'KVPF8X82', '2026-04-08 22:07:18.99+00', '2026-04-07 22:07:33.922+00'),
  ('fab30de7-b077-44d5-8ddc-efbe66e99e6f', 'qwerty@12345.com', '2026-04-07 21:44:05.567651+00', 'verified', '2026-04-07 21:44:38.186+00', NULL, 'GCHWTGKM', '2026-04-08 21:44:38.185+00', '2026-04-07 21:45:06.221+00')
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  status = EXCLUDED.status,
  invited_at = EXCLUDED.invited_at,
  verification_code = EXCLUDED.verification_code,
  code_expires_at = EXCLUDED.code_expires_at,
  code_verified_at = EXCLUDED.code_verified_at;

-- Verify the insert
SELECT id, email, status, verification_code, code_verified_at 
FROM waitlist_users 
ORDER BY created_at DESC;

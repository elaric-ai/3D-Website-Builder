-- Fix the name of the existing cloned project
-- This script renames "Cloned Project 2026-03-28" to use the first user message

-- Update the project name to use the first user message (first 50 chars)
UPDATE projects
SET name = (
  SELECT LEFT(content, 50)
  FROM chat_messages
  WHERE chat_messages.user_id = projects.user_id
    AND chat_messages.role = 'user'
  ORDER BY chat_messages.created_at ASC
  LIMIT 1
)
WHERE name LIKE 'Cloned Project%'
  AND EXISTS (
    SELECT 1
    FROM chat_messages
    WHERE chat_messages.user_id = projects.user_id
      AND chat_messages.role = 'user'
  );

-- Show the updated projects
SELECT id, name, created_at
FROM projects
WHERE name NOT LIKE 'Cloned Project%'
ORDER BY created_at DESC
LIMIT 10;

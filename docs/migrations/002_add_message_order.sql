-- ============================================
-- Migration: Add Message Order Column
-- Date: 2026-02-13
-- Description: Adds message_order column to ensure proper message ordering
-- ============================================

-- Add message_order column
ALTER TABLE public.chat_messages 
  ADD COLUMN IF NOT EXISTS message_order int;

-- Create index for efficient ordering queries
CREATE INDEX IF NOT EXISTS idx_chat_messages_order 
  ON public.chat_messages(session_id, message_order);

-- Add comment
COMMENT ON COLUMN public.chat_messages.message_order 
  IS 'Sequence number to ensure proper message ordering within a session';

-- Backfill message_order for existing messages
-- This sets the order based on created_at timestamp
WITH ordered_messages AS (
  SELECT 
    id,
    ROW_NUMBER() OVER (PARTITION BY session_id ORDER BY created_at ASC) - 1 as order_num
  FROM public.chat_messages
  WHERE message_order IS NULL
)
UPDATE public.chat_messages cm
SET message_order = om.order_num
FROM ordered_messages om
WHERE cm.id = om.id;

-- Verify the update
SELECT 
  session_id,
  COUNT(*) as message_count,
  COUNT(message_order) as ordered_count
FROM public.chat_messages
GROUP BY session_id
HAVING COUNT(*) != COUNT(message_order);

-- If the above query returns rows, some messages don't have order numbers
-- You can manually fix them or re-run the backfill

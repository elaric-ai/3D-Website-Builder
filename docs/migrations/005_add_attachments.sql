-- Migration: Add attachments table for multimodal context input
-- Date: 2024-01-XX
-- Description: Enables users to attach images and files to chat messages

-- Create attachments table
CREATE TABLE IF NOT EXISTS public.attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  chat_id uuid NOT NULL,
  message_id uuid REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  file_type text NOT NULL CHECK (file_type IN ('image', 'file')),
  mime_type text NOT NULL,
  file_name text NOT NULL,
  file_size integer NOT NULL,
  storage_url text NOT NULL,
  storage_key text NOT NULL,
  thumbnail_url text,
  signed_url text,
  signed_url_expires_at timestamptz,
  token_count integer,
  content text,
  created_at timestamptz DEFAULT now(),
  expires_at timestamptz DEFAULT now() + INTERVAL '30 days'
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_attachments_chat_id ON public.attachments(chat_id);
CREATE INDEX IF NOT EXISTS idx_attachments_message_id ON public.attachments(message_id);
CREATE INDEX IF NOT EXISTS idx_attachments_user_id ON public.attachments(user_id);
CREATE INDEX IF NOT EXISTS idx_attachments_expires_at ON public.attachments(expires_at);

-- Enable Row Level Security
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only select their own attachments
CREATE POLICY attachments_select_own ON public.attachments
  FOR SELECT USING (user_id::text = auth.uid()::text);

-- RLS Policy: Users can only insert their own attachments
CREATE POLICY attachments_insert_own ON public.attachments
  FOR INSERT WITH CHECK (user_id::text = auth.uid()::text);

-- RLS Policy: Users can only delete their own attachments
CREATE POLICY attachments_delete_own ON public.attachments
  FOR DELETE USING (user_id::text = auth.uid()::text);

-- Function to cleanup expired attachments
CREATE OR REPLACE FUNCTION cleanup_expired_attachments()
RETURNS void AS $$
BEGIN
  DELETE FROM public.attachments
  WHERE expires_at < now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission on cleanup function
GRANT EXECUTE ON FUNCTION cleanup_expired_attachments() TO authenticated;

-- Note: Schedule cleanup using pg_cron or external cron job
-- Example with pg_cron (if available):
-- SELECT cron.schedule('cleanup-attachments', '0 2 * * *', 'SELECT cleanup_expired_attachments()');

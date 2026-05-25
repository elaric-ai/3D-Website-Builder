ALTER TABLE public.chat_messages 
ADD COLUMN IF NOT EXISTS credits_used numeric(10, 6);

CREATE INDEX IF NOT EXISTS idx_chat_messages_credits ON public.chat_messages(credits_used) WHERE credits_used IS NOT NULL;

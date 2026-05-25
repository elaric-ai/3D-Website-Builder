import { modificationsRegex } from '~/utils/diff';
import { Markdown } from './Markdown';
import { AttachmentDisplay } from './AttachmentDisplay';
import type { Attachment } from '~/types/attachments';

interface UserMessageProps {
  content: string;
  attachments?: Attachment[];
  onRetry?: () => void;
  showRetry?: boolean;
}

// Character threshold above which we add a scroll container
const SCROLL_THRESHOLD = 600;

export function UserMessage({ content, attachments, onRetry, showRetry }: UserMessageProps) {
  const sanitized = sanitizeUserMessage(content);
  const isLong = sanitized.length > SCROLL_THRESHOLD;

  return (
    <div className="overflow-hidden pt-[4px] w-full">
      <div
        className={isLong ? 'max-h-[200px] overflow-y-auto break-words w-full' : 'break-words w-full'}
        style={{ wordWrap: 'break-word', overflowWrap: 'anywhere' }}
      >
        <Markdown limitedMarkdown>{sanitized}</Markdown>
      </div>
      {attachments && attachments.length > 0 && <AttachmentDisplay attachments={attachments} />}
    </div>
  );
}

function sanitizeUserMessage(content: string) {
  let sanitized = content.replace(modificationsRegex, '').trim();

  sanitized = sanitized.replace(
    /<!-- DESIGN_MODE_FILE_CONTENT_START -->[\s\S]*?<!-- DESIGN_MODE_FILE_CONTENT_END -->/g,
    '',
  );

  if (sanitized.includes('[DESIGN MODE ACTIVE]')) {
    if (!sanitized.includes('Ready to customize')) {
      sanitized = sanitized.replace(
        /(\[DESIGN MODE ACTIVE\][\s\S]*?)(\n\nThe user wants to modify[\s\S]*)?$/,
        '$1\n\nReady to customize this element. What would you like to change?',
      );
    }
  }

  return sanitized;
}

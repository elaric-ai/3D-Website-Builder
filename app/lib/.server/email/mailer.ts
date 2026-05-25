/**
 * Email Service - Production Ready
 * Uses Resend API (works in Cloudflare Workers)
 * 
 * Setup: Add RESEND_API_KEY to .dev.vars and Cloudflare secrets
 */

interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

/**
 * Send email using Resend API
 * Works in both local dev and production (Cloudflare Workers)
 */
export async function sendEmail(
  options: SendEmailOptions,
  resendApiKey?: string
): Promise<boolean> {
  const apiKey = resendApiKey || process.env.RESEND_API_KEY;
  
  console.log('[EMAIL] Checking API key...', apiKey ? 'Found' : 'Missing');
  
  if (!apiKey) {
    console.error('[EMAIL] RESEND_API_KEY not configured');
    console.error('[EMAIL] Get free API key at https://resend.com/api-keys');
    return false;
  }

  try {
    console.log('[EMAIL] Sending to:', options.to);
    console.log('[EMAIL] Subject:', options.subject);
    
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Elaric AI <noreply@elaric.ai>', // Your verified domain
        to: Array.isArray(options.to) ? options.to : [options.to],
        subject: options.subject,
        html: options.html,
        text: options.text,
      }),
    });

    console.log('[EMAIL] Response status:', response.status);

    if (!response.ok) {
      const error = await response.text();
      console.error('[EMAIL] Resend API Error:', error);
      console.error('[EMAIL] Response status:', response.status);
      return false;
    }

    const result = await response.json() as { id: string };
    console.log('[EMAIL] Message sent successfully:', result.id);
    return true;
  } catch (error) {
    console.error('[EMAIL] Error sending email:', error);
    return false;
  }
}

/**
 * Generate verification code (8 characters alphanumeric)
 */
export function generateVerificationCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

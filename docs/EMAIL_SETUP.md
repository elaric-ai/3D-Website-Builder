# Email Service Setup (Resend)

Your app now uses **Resend** for sending emails in production. It works perfectly with Cloudflare Workers!

## Why Resend?

- ✅ Works in Cloudflare Workers (no Node.js required)
- ✅ FREE tier: 3,000 emails/month, 100/day
- ✅ Simple API (just HTTP requests)
- ✅ Great deliverability
- ✅ Easy setup (5 minutes)

## Setup Steps

### 1. Create Resend Account (FREE)

1. Go to https://resend.com/signup
2. Sign up with your email
3. Verify your email

### 2. Get API Key

1. Go to https://resend.com/api-keys
2. Click "Create API Key"
3. Give it a name (e.g., "Elaric AI Production")
4. Copy the key (starts with `re_`)

### 3. Add to Local Environment

Edit `.dev.vars`:

```bash
RESEND_API_KEY=re_your_actual_key_here
```

### 4. Add to Cloudflare Production

When deploying to Cloudflare Pages:

```bash
# Option 1: Via CLI
wrangler secret put RESEND_API_KEY
# Then paste your key when prompted

# Option 2: Via Dashboard
# 1. Go to Cloudflare Dashboard
# 2. Pages > Your Project > Settings > Environment Variables
# 3. Add: RESEND_API_KEY = re_your_key_here
```

### 5. Test It!

```bash
# Build should now work
npm run build

# Deploy to production
npm run deploy
```

## Email Sending Limits

### Free Tier (Perfect for your use case)
- 3,000 emails/month
- 100 emails/day
- All features included

### If You Need More
- Pro: $20/month = 50,000 emails
- Scale: $80/month = 100,000 emails

## Default Sender Email

Currently using: `onboarding@resend.dev` (Resend's free testing domain)

### To Use Your Own Domain (Optional)

1. Go to https://resend.com/domains
2. Click "Add Domain"
3. Add your domain (e.g., `elaric.ai`)
4. Add DNS records they provide
5. Update `app/lib/.server/email/mailer.ts`:

```typescript
from: 'Elaric AI <noreply@elaric.ai>', // Your domain
```

## How It Works

The email service automatically:
- Sends verification codes to waitlist users
- Works in both local dev and production
- Uses simple HTTP API (no SMTP complexity)
- Handles errors gracefully

## Troubleshooting

### "RESEND_API_KEY not configured"
- Make sure you added the key to `.dev.vars` (local)
- Make sure you added it to Cloudflare secrets (production)

### Emails not arriving
- Check Resend dashboard: https://resend.com/emails
- Check spam folder
- Verify recipient email is valid
- Check daily limit (100 emails/day on free tier)

### Build errors
- Make sure you removed nodemailer from dependencies
- Run `pnpm install` to update packages
- Clear build cache: `rm -rf .dist build`

## Support

- Resend Docs: https://resend.com/docs
- Resend Support: https://resend.com/support

<div align="center">

# 🚀 Elaric AI - Deployment & Setup Guide

**Complete guide to deploying and configuring Elaric AI**

[![Cloudflare Pages](https://img.shields.io/badge/Deploy-Cloudflare%20Pages-orange?logo=cloudflare)](https://pages.cloudflare.com)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel)](https://vercel.com)
[![Supabase](https://img.shields.io/badge/Database-Supabase-green?logo=supabase)](https://supabase.com)

</div>

---

## 📋 Table of Contents

- [Tech Stack Overview](#-tech-stack-overview)
- [Prerequisites](#-prerequisites)
- [Quick Start](#-quick-start)
- [Environment Configuration](#-environment-configuration)
- [Supabase Setup](#-supabase-setup)
- [Stripe Configuration](#-stripe-configuration)
- [Cloudflare Deployment](#-cloudflare-deployment)
- [Vercel Domain Setup](#-vercel-domain-setup)
- [Optional Services](#-optional-services)
- [Production Checklist](#-production-checklist)
- [Troubleshooting](#-troubleshooting)

---

## 🛠 Tech Stack Overview

Elaric AI is built with modern web technologies optimized for performance and scalability:

### **Core Framework**
- **[Remix](https://remix.run)** - Full-stack React framework with server-side rendering
- **[Vite](https://vitejs.dev)** - Lightning-fast build tool and dev server
- **[React 18](https://react.dev)** - UI library with concurrent features
- **[TypeScript](https://www.typescriptlang.org)** - Type-safe JavaScript

### **Runtime & Deployment**
- **[Cloudflare Workers](https://workers.cloudflare.com)** - Edge runtime for serverless functions
- **[Cloudflare Pages](https://pages.cloudflare.com)** - Static site hosting with edge functions
- **[Wrangler](https://developers.cloudflare.com/workers/wrangler/)** - CLI for Cloudflare deployment
- **[WebContainers](https://webcontainers.io)** - In-browser Node.js runtime (by StackBlitz)

### **Database & Authentication**
- **[Supabase](https://supabase.com)** - PostgreSQL database with built-in auth
  - Platform DB: Users, projects, chat history, credits
  - User Apps DB: Data for generated applications

### **AI & LLM Providers**
- **[OpenRouter](https://openrouter.ai)** - Unified API for multiple LLM providers (recommended)
- **[Groq](https://console.groq.com)** - Ultra-fast inference for open models
- **[OpenAI](https://platform.openai.com)** - GPT-4 and GPT-3.5 models
- **[Anthropic Claude](https://www.anthropic.com)** - Via OpenRouter

### **Payments & Billing**
- **[Stripe](https://stripe.com)** - Subscription management and payment processing
  - Three tiers: Cruise ($9/mo), Accelerate ($40/mo), Take Off ($200/mo)
  - Credit-based usage tracking

### **Media & Assets**
- **[Cloudinary](https://cloudinary.com)** - Image upload, storage, and transformation
- **[Unsplash](https://unsplash.com)** - Stock photo integration
- **[Sharp](https://sharp.pixelplumbing.com)** - High-performance image processing

### **Additional Services**
- **[ElevenLabs](https://elevenlabs.io)** - Text-to-speech for voice mode
- **[Resend](https://resend.com)** - Transactional email delivery
- **[Tavily](https://tavily.com)** - Web search API for AI context
- **[E2B](https://e2b.dev)** - Cloud sandbox runtime for code execution

### **Development Tools**
- **[pnpm](https://pnpm.io)** - Fast, disk-efficient package manager
- **[UnoCSS](https://unocss.dev)** - Instant on-demand atomic CSS engine
- **[ESLint](https://eslint.org)** + **[Prettier](https://prettier.io)** - Code quality and formatting
- **[Vitest](https://vitest.dev)** - Unit testing framework

### **UI Components**
- **[Radix UI](https://www.radix-ui.com)** - Unstyled, accessible component primitives
- **[Framer Motion](https://www.framer.com/motion/)** - Animation library
- **[CodeMirror 6](https://codemirror.net)** - In-browser code editor
- **[xterm.js](https://xtermjs.org)** - Terminal emulator

---

## ✅ Prerequisites

Before you begin, ensure you have the following installed and configured:

### **Required Software**
- **Node.js** ≥ 18.18.0 ([Download](https://nodejs.org))
- **pnpm** 9.x - Install globally:
  ```bash
  npm install -g pnpm@9
  ```

### **Required Accounts**
1. **[Supabase](https://supabase.com)** - Free tier available
2. **[Stripe](https://stripe.com)** - For payment processing
3. **[OpenRouter](https://openrouter.ai)** OR **[Groq](https://console.groq.com)** - For AI models
4. **[Cloudflare](https://cloudflare.com)** - Free tier available

### **Optional Accounts** (for full features)
- **[Vercel](https://vercel.com)** - For custom domain management
- **[Cloudinary](https://cloudinary.com)** - For image uploads
- **[ElevenLabs](https://elevenlabs.io)** - For voice mode
- **[Unsplash](https://unsplash.com/developers)** - For stock photos
- **[Resend](https://resend.com)** - For transactional emails

---

## 🚀 Quick Start

### 1. Clone the Repository

```bash
git clone https://github.com/your-org/elaric-ai.git
cd elaric-ai
```

### 2. Install Dependencies

```bash
pnpm install
```

This will install all required packages including:
- Remix and React
- Cloudflare Workers types
- Supabase client
- Stripe SDK
- AI provider SDKs
- UI libraries

### 3. Set Up Environment Variables

Elaric uses **two separate environment files** with identical content:

| File | Purpose | Used By |
|------|---------|---------|
| `.dev.vars` | Cloudflare Workers secrets | `wrangler pages dev` |
| `.env.local` | Vite environment variables | `remix vite:dev` |

Copy the example files:

```bash
cp .dev.vars.example .dev.vars
cp .env.local.example .env.local
```

> ⚠️ **Important**: Both files must contain the **same values**. They are already in `.gitignore` and will never be committed.

### 4. Configure Minimum Required Variables

Edit both `.dev.vars` and `.env.local` with these minimum values:

```bash
# 1. Choose an LLM provider (OpenRouter recommended)
OPENROUTER_API_KEY=sk-or-v1-your-key-here
OPENROUTER_MODEL=google/gemini-2.5-flash

# 2. Supabase credentials (see Supabase Setup section)
PLATFORM_SUPABASE_URL=https://xxxxx.supabase.co
PLATFORM_SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...
PLATFORM_SUPABASE_ANON_KEY=eyJhbGc...

# Legacy aliases (same values as above)
SUPABASE_URL=https://xxxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...
SUPABASE_ANON_KEY=eyJhbGc...

# 3. Stripe keys (see Stripe Configuration section)
STRIPE_SECRET_KEY=sk_test_...
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Stripe Price IDs (create in Stripe Dashboard)
STRIPE_PRICE_ID_Cruise=price_...
STRIPE_PRICE_ID_Accelerate=price_...
STRIPE_PRICE_ID_TakeOff=price_...
```

### 5. Run Development Server

```bash
pnpm dev
```

The app will be available at **http://localhost:5173**

To test with the full Cloudflare Workers runtime:

```bash
pnpm preview
```

---

## 🔐 Environment Configuration

### Complete Environment Variables Reference

<details>
<summary><strong>Click to expand full environment variables list</strong></summary>

#### **LLM Provider Configuration**

```bash
# Choose provider: openrouter | groq | openai
LLM_PROVIDER=openrouter

# OpenRouter (recommended)
OPENROUTER_API_KEY=sk-or-v1-...
OPENROUTER_API_KEY_1=sk-or-v1-...  # Primary key
OPENROUTER_API_KEY_2=sk-or-v1-...  # Optional: Backup key for rate limit rotation
OPENROUTER_MODEL=google/gemini-2.5-flash

# Groq (fast, free tier available)
GROQ_API_KEY=gsk_...
GROQ_MODEL=llama-3.1-70b-versatile

# OpenAI
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o
```

#### **Supabase Configuration**

```bash
# Platform Database (users, projects, credits)
PLATFORM_SUPABASE_URL=https://xxxxx.supabase.co
PLATFORM_SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...
PLATFORM_SUPABASE_ANON_KEY=eyJhbGc...

# Legacy aliases (backward compatibility)
SUPABASE_URL=https://xxxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...
SUPABASE_ANON_KEY=eyJhbGc...
```

#### **Stripe Configuration**

```bash
# API Keys
STRIPE_SECRET_KEY=sk_live_...
VITE_STRIPE_PUBLISHABLE_KEY=pk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Price IDs (create in Stripe Dashboard → Products)
STRIPE_PRICE_ID_Cruise=price_...       # $9/month
STRIPE_PRICE_ID_Accelerate=price_...   # $40/month
STRIPE_PRICE_ID_TakeOff=price_...      # $200/month
```

#### **Subscription Plan Configuration**

```bash
# Cruise Plan
PLAN_CRUISE_CREDITS=300
PLAN_CRUISE_PERIOD=month
PLAN_CRUISE_PRICE=9

# Accelerate Plan
PLAN_ACCELERATE_CREDITS=5000
PLAN_ACCELERATE_PERIOD=month
PLAN_ACCELERATE_PRICE=40

# Take Off Plan
PLAN_TAKEOFF_CREDITS=20000
PLAN_TAKEOFF_PERIOD=month
PLAN_TAKEOFF_PRICE=200

# Pricing Configuration
PROFIT_MARGIN=1.5  # 1.5 = 50% margin on provider costs
DEFAULT_INPUT_COST=1.00
DEFAULT_OUTPUT_COST=3.00
```

#### **Cloudflare Configuration**

```bash
CLOUDFLARE_API_TOKEN=your-api-token
CLOUDFLARE_ACCOUNT_ID=your-account-id
CLOUDFLARE_CUSTOM_DOMAIN=app.yourdomain.com  # Optional
```

#### **Vercel Configuration**

```bash
VERCEL_API_TOKEN=your-vercel-token
VERCEL_CUSTOM_DOMAIN_BASE=app.yourdomain.com
```

#### **Optional Services**

```bash
# ElevenLabs (Voice Mode)
ELEVENLABS_API_KEY=your-key
ELEVENLABS_VOICE_ID=your-voice-id

# Unsplash (Stock Photos)
UNSPLASH_ACCESS_KEY=your-access-key
UNSPLASH_SECRET_KEY=your-secret-key

# Cloudinary (Image Uploads)
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
CLOUDINARY_UPLOAD_PRESET=your-preset

# Tavily (Web Search)
TAVILY_API_KEY=your-tavily-key

# Serper (Alternative Search)
SERPER_API_KEY=your-serper-key

# E2B (Cloud Sandbox)
E2B_API_KEY=your-e2b-key

# Resend (Email)
RESEND_API_KEY=your-resend-key
```

#### **Feature Flags**

```bash
USE_AGENTIC_LOOP=true
```

</details>

---

## 🗄️ Supabase Setup

### Step 1: Create Supabase Projects

You need **one Supabase project** (can use the same for both databases in development):

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard)
2. Click **"New Project"**
3. Choose a name (e.g., `elaric-platform`)
4. Set a strong database password
5. Select a region close to your users

### Step 2: Get Your Credentials

From your Supabase project dashboard:

1. Go to **Settings → API**
2. Copy the following values:
   - **Project URL** → `PLATFORM_SUPABASE_URL`
   - **anon public** key → `PLATFORM_SUPABASE_ANON_KEY`
   - **service_role** key → `PLATFORM_SUPABASE_SERVICE_ROLE_KEY`

Add these to both `.dev.vars` and `.env.local`.

### Step 3: Run Database Migrations

You have two options:

#### **Option A: Using Supabase CLI** (Recommended)

```bash
# Install Supabase CLI
brew install supabase/tap/supabase

# Login to Supabase
supabase login

# Link your project
supabase link --project-ref your-project-ref

# Push migrations
supabase db push
```

#### **Option B: Manual SQL Execution**

1. Go to your Supabase dashboard
2. Navigate to **SQL Editor**
3. Run the SQL files from the `database-migrations/` folder in order
4. Or import the complete schema from `database-schema-export.sql`

### Step 4: Fix Subscription Tier Constraint

Run this SQL in the Supabase SQL Editor:

```sql
-- Allow null subscription_tier for new users
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_subscription_tier_check;

ALTER TABLE users ADD CONSTRAINT users_subscription_tier_check
  CHECK (
    subscription_tier IS NULL OR 
    subscription_tier IN ('cruise', 'accelerate', 'takeoff', 'enterprise_plus')
  );

ALTER TABLE users ALTER COLUMN subscription_tier SET DEFAULT NULL;

-- Clear fake 'cruise' tier from users who never paid
UPDATE users
SET subscription_tier = NULL
WHERE stripe_subscription_id IS NULL
  AND subscription_tier = 'cruise';
```

### Step 5: Configure Row Level Security (RLS)

Ensure RLS policies are enabled for security:

```sql
-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_credits ENABLE ROW LEVEL SECURITY;

-- Users can only read/update their own data
CREATE POLICY "Users can view own data" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own data" ON users
  FOR UPDATE USING (auth.uid() = id);

-- Similar policies for other tables...
```

### Database Schema Overview

The platform database includes these main tables:

- **`users`** - User accounts, subscription tiers, Stripe customer IDs
- **`projects`** - User-created projects and their metadata
- **`chat_messages`** - Conversation history
- **`user_credits`** - Credit balance and usage tracking
- **`deployments`** - Deployment history and URLs
- **`api_keys`** - User API keys for programmatic access

---

## 💳 Stripe Configuration

### Step 1: Create Stripe Account

1. Sign up at [stripe.com](https://stripe.com)
2. Complete account verification
3. Switch to **Test Mode** for development

### Step 2: Get API Keys

1. Go to **Developers → API Keys**
2. Copy:
   - **Publishable key** → `VITE_STRIPE_PUBLISHABLE_KEY`
   - **Secret key** → `STRIPE_SECRET_KEY`

### Step 3: Create Products and Prices

1. Go to **Products → Add Product**
2. Create three products:

#### **Cruise Plan**
- Name: `Cruise`
- Description: `Entry-level plan with 300 credits/month`
- Pricing: **$9.00 USD / month** (recurring)
- Copy the **Price ID** → `STRIPE_PRICE_ID_Cruise`

#### **Accelerate Plan**
- Name: `Accelerate`
- Description: `Most popular plan with 5,000 credits/month`
- Pricing: **$40.00 USD / month** (recurring)
- Copy the **Price ID** → `STRIPE_PRICE_ID_Accelerate`

#### **Take Off Plan**
- Name: `Take Off`
- Description: `Power user plan with 20,000 credits/month`
- Pricing: **$200.00 USD / month** (recurring)
- Copy the **Price ID** → `STRIPE_PRICE_ID_TakeOff`

### Step 4: Configure Webhook

#### **For Production:**

1. Go to **Developers → Webhooks → Add Endpoint**
2. Endpoint URL: `https://your-domain.com/api/stripe/webhook`
3. Select these events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_succeeded`
   - `invoice.payment_failed`
4. Copy the **Signing Secret** → `STRIPE_WEBHOOK_SECRET`

#### **For Local Development:**

Install the Stripe CLI:

```bash
brew install stripe/stripe-cli/stripe
```

Login and forward webhooks:

```bash
stripe login
stripe listen --forward-to localhost:5173/api/stripe/webhook
```

Copy the webhook signing secret from the output.

### Step 5: Test the Integration

1. Start your dev server: `pnpm dev`
2. Navigate to the pricing page
3. Click "Subscribe" on any plan
4. Use Stripe test card: `4242 4242 4242 4242`
5. Verify the subscription appears in your Stripe dashboard

---

## ☁️ Cloudflare Deployment

### Step 1: Update Wrangler Configuration

Edit `wrangler.toml` and change the deployment name:

```toml
#:schema node_modules/wrangler/config-schema.json
name = "your-app-name"  # ← Change this to your desired name
compatibility_flags = ["nodejs_compat_v2"]
compatibility_date = "2024-07-01"
pages_build_output_dir = "./build/client"

[vars]
# Production environment variables go here
# Secrets should be set via: wrangler secret put SECRET_NAME
```

### Step 2: Login to Cloudflare

```bash
npx wrangler login
```

This will open a browser window to authenticate.

### Step 3: Build the Application

```bash
pnpm run build
```

This command:
1. Runs `remix vite:build`
2. Compiles TypeScript
3. Bundles assets with Vite
4. Generates optimized client and server builds
5. Outputs to `./build/client` and `./build/server`

### Step 4: Deploy to Cloudflare Pages

```bash
npx wrangler pages deploy
```

Or use the combined command:

```bash
pnpm run deploy
```

This runs `pnpm run build && wrangler pages deploy`.

### Step 5: Set Production Environment Variables

You **cannot** use `.dev.vars` in production. Set secrets via Wrangler:

```bash
# Set each secret individually
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put OPENROUTER_API_KEY
# ... etc for all sensitive keys
```

Or set them in the Cloudflare Dashboard:

1. Go to **Workers & Pages → Your Project**
2. Click **Settings → Environment Variables**
3. Add all variables from your `.dev.vars` file
4. Click **Save**

### Step 6: Configure Custom Domain (Optional)

1. In Cloudflare Dashboard, go to your Pages project
2. Click **Custom Domains → Set up a custom domain**
3. Enter your domain (e.g., `app.yourdomain.com`)
4. Follow DNS configuration instructions
5. Wait for SSL certificate provisioning (usually < 5 minutes)

### Continuous Deployment with GitHub

1. Push your code to GitHub
2. In Cloudflare Dashboard, go to **Workers & Pages → Create Application**
3. Select **Pages → Connect to Git**
4. Choose your repository
5. Configure build settings:
   - **Build command**: `pnpm run build`
   - **Build output directory**: `build/client`
   - **Root directory**: `/`
6. Add environment variables
7. Click **Save and Deploy**

Now every push to `main` will automatically deploy!

---

## 🌐 Vercel Domain Setup

While the app runs on Cloudflare, you can use Vercel for custom domain management for user-deployed apps.

### Step 1: Create Vercel Account

1. Sign up at [vercel.com](https://vercel.com)
2. Complete account setup

### Step 2: Generate API Token

1. Go to **Settings → Tokens**
2. Click **Create Token**
3. Name it `Elaric AI Integration`
4. Set scope to **Full Account**
5. Copy the token → `VERCEL_API_TOKEN`

### Step 3: Configure Domain Base

Set your custom domain base in environment variables:

```bash
VERCEL_CUSTOM_DOMAIN_BASE=app.yourdomain.com
```

User-deployed apps will be accessible at:
- `username-projectname.app.yourdomain.com`

### Step 4: Add Domain to Vercel

1. Go to **Domains** in Vercel dashboard
2. Add your domain
3. Configure DNS records as instructed
4. Enable wildcard subdomain support

---

## 🔧 Optional Services

### ElevenLabs (Voice Mode)

1. Sign up at [elevenlabs.io](https://elevenlabs.io)
2. Go to **Profile → API Keys**
3. Copy your API key → `ELEVENLABS_API_KEY`
4. Choose a voice from **VoiceLab**
5. Copy the Voice ID → `ELEVENLABS_VOICE_ID`

### Unsplash (Stock Photos)

1. Create an app at [unsplash.com/developers](https://unsplash.com/developers)
2. Copy **Access Key** → `UNSPLASH_ACCESS_KEY`
3. Copy **Secret Key** → `UNSPLASH_SECRET_KEY`

### Cloudinary (Image Uploads)

1. Sign up at [cloudinary.com](https://cloudinary.com)
2. Go to **Dashboard**
3. Copy:
   - **Cloud Name** → `CLOUDINARY_CLOUD_NAME`
   - **API Key** → `CLOUDINARY_API_KEY`
   - **API Secret** → `CLOUDINARY_API_SECRET`
4. Create an upload preset:
   - Go to **Settings → Upload**
   - Click **Add upload preset**
   - Set to **Unsigned**
   - Copy preset name → `CLOUDINARY_UPLOAD_PRESET`

### Tavily (Web Search)

1. Sign up at [tavily.com](https://tavily.com)
2. Get your API key → `TAVILY_API_KEY`

### E2B (Cloud Sandbox)

1. Sign up at [e2b.dev](https://e2b.dev)
2. Go to **Dashboard → API Keys**
3. Copy your key → `E2B_API_KEY`

---

## ✅ Production Checklist

Before going live, ensure you've completed:

### **Security**
- [ ] All environment variables set in Cloudflare (not using `.dev.vars`)
- [ ] Stripe webhook secret configured
- [ ] Supabase RLS policies enabled
- [ ] Service role keys kept secret (never exposed to client)
- [ ] CORS configured properly in Supabase

### **Stripe**
- [ ] Switched from Test Mode to Live Mode
- [ ] Live API keys configured
- [ ] Production webhook endpoint added
- [ ] All three subscription products created
- [ ] Price IDs updated in environment variables

### **Supabase**
- [ ] Database migrations applied
- [ ] RLS policies tested
- [ ] Backup strategy configured
- [ ] Connection pooling enabled (if needed)

### **Cloudflare**
- [ ] Custom domain configured
- [ ] SSL certificate active
- [ ] Environment variables set
- [ ] Build successful
- [ ] Edge caching configured

### **Monitoring**
- [ ] Error tracking set up (e.g., Sentry)
- [ ] Analytics configured
- [ ] Uptime monitoring enabled
- [ ] Log aggregation configured

### **Performance**
- [ ] Lighthouse score > 90
- [ ] Images optimized
- [ ] Bundle size analyzed
- [ ] CDN configured for assets

---

## 🐛 Troubleshooting

### Build Errors

**Error: `Cannot find module 'wrangler'`**

```bash
pnpm install
```

**Error: `Type error in TypeScript`**

```bash
pnpm run typecheck
```

Fix any type errors before building.

### Deployment Issues

**Error: `Unauthorized` when deploying**

```bash
npx wrangler logout
npx wrangler login
```

**Error: `Pages project not found`**

Create the project first:

```bash
npx wrangler pages project create your-app-name
```

### Supabase Connection Issues

**Error: `Invalid API key`**

- Verify you're using the correct project URL
- Check that you copied the full key (they're very long)
- Ensure no extra spaces or line breaks

**Error: `Row Level Security policy violation`**

- Check RLS policies are correctly configured
- Verify user authentication is working
- Use service role key for admin operations

### Stripe Webhook Issues

**Error: `Webhook signature verification failed`**

- Verify `STRIPE_WEBHOOK_SECRET` matches your endpoint
- For local dev, ensure Stripe CLI is running
- Check webhook endpoint URL is correct

### Runtime Errors

**Error: `WebContainer failed to boot`**

- Check browser compatibility (Chrome/Edge recommended)
- Ensure SharedArrayBuffer is enabled
- Verify CORS headers are set correctly

**Error: `Credit deduction failed`**

- Check Supabase connection
- Verify user has sufficient credits
- Check credit calculation logic in `app/lib/.server/credits/`

---

## 📚 Additional Resources

- **[Remix Documentation](https://remix.run/docs)**
- **[Cloudflare Workers Docs](https://developers.cloudflare.com/workers/)**
- **[Supabase Documentation](https://supabase.com/docs)**
- **[Stripe API Reference](https://stripe.com/docs/api)**
- **[OpenRouter Models](https://openrouter.ai/models)**
- **[WebContainers API](https://webcontainers.io/api)**

---

## 🤝 Support

- **Issues**: [GitHub Issues](https://github.com/your-org/elaric-ai/issues)
- **Discussions**: [GitHub Discussions](https://github.com/your-org/elaric-ai/discussions)
- **Email**: support@elaric.ai

---

<div align="center">

**Built with ❤️ by the Elaric team**

[Website](https://elaric.ai) • [Documentation](https://docs.elaric.ai) • [Discord](https://discord.gg/elaric)

</div>

# Stripe Setup Checklist

## ✅ Completed Steps

1. ✅ Installed Stripe SDK (`pnpm add stripe`)
2. ✅ Created Stripe client configuration (`app/lib/.server/stripe/client.ts`)
3. ✅ Created subscription management service (`app/lib/.server/stripe/subscription.ts`)
4. ✅ Created API routes:
   - `/api/stripe/create-checkout` - Checkout session creation
   - `/api/stripe/create-portal` - Customer portal access
   - `/api/stripe/webhook` - Webhook handler
5. ✅ Updated plans page with Stripe integration
6. ✅ Updated pricing page with Stripe checkout
7. ✅ Added environment variables to `.env.local` and `.dev.vars`
8. ✅ Created comprehensive documentation (`docs/STRIPE_INTEGRATION.md`)

## 🔧 Manual Steps Required

### 1. Verify Stripe Products & Prices

Go to Stripe Dashboard → Products and verify:

- **Cruise Plan** (Free)
  - Price ID: `price_1SMPRqKupx5ldnkjeVrXmHr2`
  - Amount: $0
  - Billing: Daily

- **Accelerate Plan**
  - Price ID: `price_1SMPPHKupx5ldnkjVwWjTpEJ`
  - Amount: $40
  - Billing: Monthly

- **Take Off Plan**
  - Price ID: `price_1SNJ0lKupx5ldnkjYQksv6jw`
  - Amount: $200
  - Billing: Monthly

### 2. Configure Webhook Endpoint

1. Go to Stripe Dashboard → Developers → Webhooks
2. Click "Add endpoint"
3. Enter URL: `https://your-domain.com/api/stripe/webhook`
4. Select events:
   - ✅ `checkout.session.completed`
   - ✅ `customer.subscription.updated`
   - ✅ `customer.subscription.deleted`
   - ✅ `invoice.payment_succeeded`
   - ✅ `invoice.payment_failed`
5. Copy webhook signing secret
6. Update `STRIPE_WEBHOOK_SECRET` in environment variables

### 3. Test Locally with Stripe CLI

```bash
# Install Stripe CLI
# Windows: scoop install stripe
# Mac: brew install stripe/stripe-cli/stripe
# Linux: Download from https://github.com/stripe/stripe-cli/releases

# Login to Stripe
stripe login

# Forward webhooks to local dev server
stripe listen --forward-to localhost:5173/api/stripe/webhook

# In another terminal, start dev server
pnpm dev

# Test checkout flow
# 1. Go to http://localhost:5173/plans
# 2. Click "Upgrade" on Accelerate plan
# 3. Use test card: 4242 4242 4242 4242
# 4. Complete checkout
# 5. Verify webhook received in Stripe CLI terminal
# 6. Verify subscription updated in database
```

### 4. Test Webhook Events

```bash
# Trigger test events
stripe trigger checkout.session.completed
stripe trigger customer.subscription.updated
stripe trigger customer.subscription.deleted
```

### 5. Production Deployment

Before deploying to production:

1. ✅ Replace test keys with live keys in Cloudflare Workers environment
2. ✅ Update webhook endpoint to production URL
3. ✅ Test complete payment flow in production
4. ✅ Monitor Stripe Dashboard for errors
5. ✅ Set up email notifications for payment failures

## 🧪 Testing Checklist

### Checkout Flow
- [ ] User can click "Upgrade" and see Stripe Checkout
- [ ] Payment with test card succeeds
- [ ] User redirected back with success message
- [ ] Subscription tier updated in database
- [ ] Credits allocated correctly

### Customer Portal
- [ ] "Manage Subscription" button visible for paid users
- [ ] Portal opens successfully
- [ ] User can view invoices
- [ ] User can update payment method
- [ ] User can cancel subscription

### Webhooks
- [ ] `checkout.session.completed` activates subscription
- [ ] `customer.subscription.updated` updates plan
- [ ] `customer.subscription.deleted` downgrades to free
- [ ] All webhook events logged in database

### Edge Cases
- [ ] User already on plan can't upgrade to same plan
- [ ] Free plan doesn't show "Manage Subscription" button
- [ ] Cancelled subscription shows correct status
- [ ] Payment failure handled gracefully

## 📊 Monitoring

After deployment, monitor:

1. Stripe Dashboard → Payments (successful payments)
2. Stripe Dashboard → Webhooks → Recent deliveries (webhook success rate)
3. Database → `subscription_changes` table (subscription history)
4. Database → `users` table (subscription status)

## 🆘 Troubleshooting

### Webhook not working
- Check webhook URL is accessible
- Verify webhook secret matches
- Check Stripe Dashboard → Webhooks → Recent deliveries for errors

### Payment succeeds but subscription not activated
- Check webhook logs
- Verify metadata (userId, plan) in checkout session
- Check database for subscription update

### User can't access Customer Portal
- Verify user has `stripe_customer_id` in database
- Check Stripe Dashboard → Customers

## 📚 Documentation

Full documentation available in `docs/STRIPE_INTEGRATION.md`

## ✨ Features

- ✅ Secure payment processing via Stripe
- ✅ Automatic subscription management
- ✅ Real-time webhook updates
- ✅ Customer portal for self-service
- ✅ Credit allocation based on plan
- ✅ Subscription change logging
- ✅ Payment failure handling
- ✅ Test mode for development

## 🎉 Ready to Go!

The Stripe integration is complete and ready for testing. Follow the manual steps above to configure webhooks and test the payment flow.

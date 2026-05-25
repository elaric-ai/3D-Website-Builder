# Credit System Module

This module implements a credit-based pricing system for AI usage tracking and billing.

## Formula

```
Credit Cost = Provider Cost × 1.5
```

This adds a 50% profit margin on top of provider costs.

## Quick Start

```typescript
import { calculateCredits, deductCredits, getCreditBalance } from '~/lib/.server/credits';

// 1. Calculate credits from token usage
const creditCalc = calculateCredits('anthropic/claude-3.5-haiku', {
  promptTokens: 1000,
  completionTokens: 500,
  totalTokens: 1500,
});

console.log('Credit cost:', creditCalc.creditCost); // 0.00420

// 2. Deduct credits from user
const result = await deductCredits({
  userId: user.id,
  amount: creditCalc.creditCost,
  type: 'deduction',
  description: 'AI generation',
  metadata: { model, tokens, projectId }
}, env);

// 3. Get user's balance
const balance = await getCreditBalance(user.id, env);
console.log('Remaining:', balance.remainingCredits);
```

## Module Structure

```
credits/
├── pricing-config.ts   # Model pricing (cost per million tokens)
├── calculator.ts       # Credit calculation logic
├── balance.ts         # Balance management (get/deduct)
├── index.ts           # Main exports
└── README.md          # This file
```

## Files

### pricing-config.ts

Stores provider costs for each AI model.

**Key exports:**
- `MODEL_PRICING` - Pricing for all supported models
- `getModelPricing(modelId)` - Get pricing for a specific model
- `PROFIT_MARGIN` - Profit multiplier (1.5 = 50%)

**Example:**
```typescript
import { getModelPricing } from './pricing-config';

const pricing = getModelPricing('anthropic/claude-3.5-haiku');
// Returns: { inputCostPerMillion: 0.80, outputCostPerMillion: 4.00 }
```

### calculator.ts

Converts token usage to credit cost.

**Key exports:**
- `calculateCredits(modelId, usage)` - Main calculation function
- `calculateCreditsFromCost(usd)` - Convert USD to credits
- `formatCredits(credits)` - Format for display
- `creditsToUSD(credits)` - Convert credits to USD

**Example:**
```typescript
import { calculateCredits, formatCredits } from './calculator';

const calc = calculateCredits('anthropic/claude-3.5-haiku', {
  promptTokens: 1000,
  completionTokens: 500,
  totalTokens: 1500,
});

console.log('Provider cost:', calc.providerCostUSD); // 0.00280
console.log('Credit cost:', calc.creditCost);        // 0.00420
console.log('Formatted:', formatCredits(calc.creditCost)); // "0.0042"
```

### balance.ts

Manages user credit balances and transactions.

**Key exports:**
- `getCreditBalance(userId, env)` - Get user's current balance
- `deductCredits(transaction, env)` - Deduct credits from user
- `getCreditHistory(userId, limit, env)` - Get transaction history

**Example:**
```typescript
import { getCreditBalance, deductCredits } from './balance';

// Get balance
const balance = await getCreditBalance(userId, env);
console.log('Total:', balance.totalCredits);      // 400
console.log('Used:', balance.usedCredits);        // 0.0042
console.log('Remaining:', balance.remainingCredits); // 399.9958

// Deduct credits
const result = await deductCredits({
  userId,
  amount: 0.00420,
  type: 'deduction',
  description: 'AI generation - Claude 3.5 Haiku',
  metadata: {
    model: 'anthropic/claude-3.5-haiku',
    promptTokens: 1000,
    completionTokens: 500,
    totalTokens: 1500,
    projectId: 'project-uuid',
  }
}, env);

if (result.success) {
  console.log('New balance:', result.newBalance);
} else {
  console.error('Error:', result.error);
}
```

## Types

### TokenUsage

```typescript
interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}
```

### CreditCalculation

```typescript
interface CreditCalculation {
  providerCostUSD: number;    // What we pay the provider
  creditCost: number;          // What we charge (provider cost + 50%)
  inputCostUSD: number;        // Cost for input tokens
  outputCostUSD: number;       // Cost for output tokens
  tokensUsed: TokenUsage;
  modelId: string;
}
```

### CreditBalance

```typescript
interface CreditBalance {
  userId: string;
  totalCredits: number;      // Total credits allocated (based on plan)
  usedCredits: number;       // Credits consumed today
  remainingCredits: number;  // Credits left
  resetDate: string;         // When credits reset (daily)
  plan: string;              // User's subscription plan
}
```

### CreditTransaction

```typescript
interface CreditTransaction {
  userId: string;
  amount: number;            // Positive for allocation, negative for deduction
  type: 'deduction' | 'allocation' | 'refund';
  description: string;
  metadata?: any;            // Model, tokens, cost, projectId, etc.
}
```

## Usage Examples

### Example 1: Basic Credit Deduction

```typescript
import { calculateCredits, deductCredits } from '~/lib/.server/credits';

// After AI response
const usage = {
  promptTokens: 1000,
  completionTokens: 500,
  totalTokens: 1500,
};

// Calculate credits
const creditCalc = calculateCredits('anthropic/claude-3.5-haiku', usage);

// Deduct from user
await deductCredits({
  userId: user.id,
  amount: creditCalc.creditCost,
  type: 'deduction',
  description: 'AI generation',
  metadata: {
    model: 'anthropic/claude-3.5-haiku',
    ...usage,
    projectId,
  }
}, env);
```

### Example 2: Check Balance Before Request

```typescript
import { getCreditBalance, calculateCredits } from '~/lib/.server/credits';

// Get current balance
const balance = await getCreditBalance(user.id, env);

// Estimate cost (rough estimate before actual usage)
const estimatedCost = calculateCredits('anthropic/claude-3.5-haiku', {
  promptTokens: 1000,  // Estimate
  completionTokens: 500,
  totalTokens: 1500,
});

// Check if user has enough credits
if (balance.remainingCredits < estimatedCost.creditCost) {
  throw new Error('Insufficient credits');
}

// Proceed with AI request...
```

### Example 3: Agentic Loop with Multiple Iterations

```typescript
import { calculateCredits, deductCredits } from '~/lib/.server/credits';

// After agentic loop completes
const totalUsage = {
  promptTokens: 5000,    // Sum of all iterations
  completionTokens: 2500,
  totalTokens: 7500,
};

// Calculate total credits
const creditCalc = calculateCredits('anthropic/claude-3.5-sonnet', totalUsage);

// Deduct once for entire loop
await deductCredits({
  userId: user.id,
  amount: creditCalc.creditCost,
  type: 'deduction',
  description: 'AI generation (agentic)',
  metadata: {
    model: 'anthropic/claude-3.5-sonnet',
    ...totalUsage,
    projectId,
    iterations: 3,
    toolCalls: 5,
  }
}, env);
```

### Example 4: Display Balance in UI

```typescript
import { getCreditBalance } from '~/lib/.server/credits';

// In loader function
export async function loader({ request, context }) {
  const { user } = await getCurrentUser(request);
  const balance = await getCreditBalance(user.id, context.cloudflare.env);
  
  return json({ balance });
}

// In component
export default function Component() {
  const { balance } = useLoaderData<typeof loader>();
  
  return (
    <div>
      <p>Credits: {balance.remainingCredits.toFixed(2)} / {balance.totalCredits}</p>
      <progress 
        value={balance.usedCredits} 
        max={balance.totalCredits} 
      />
    </div>
  );
}
```

## Model Pricing

Current pricing (as of 2024):

| Model | Input (per 1M) | Output (per 1M) | User Pays (Input) | User Pays (Output) |
|-------|----------------|-----------------|-------------------|-------------------|
| Claude 3.5 Haiku | $0.80 | $4.00 | $1.20 | $6.00 |
| Claude 3.5 Sonnet | $3.00 | $15.00 | $4.50 | $22.50 |
| Claude 3 Opus | $15.00 | $75.00 | $22.50 | $112.50 |
| GPT-4o | $2.50 | $10.00 | $3.75 | $15.00 |
| GPT-4o Mini | $0.15 | $0.60 | $0.225 | $0.90 |

## Credit Allocation

| Plan | Daily Credits | Monthly Equivalent |
|------|--------------|-------------------|
| Free | 400 | ~12,000 |
| Pro | 4,000 | ~120,000 |
| Enterprise | 20,000 | ~600,000 |

## Database Schema

```sql
CREATE TABLE credit_transactions (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES users(id),
  amount numeric(10, 6),  -- Negative for deduction
  type text,              -- 'deduction', 'allocation', 'refund'
  description text,
  metadata jsonb,
  created_at timestamptz
);
```

## Testing

```typescript
// Test credit calculation
import { calculateCredits } from '~/lib/.server/credits';

const result = calculateCredits('anthropic/claude-3.5-haiku', {
  promptTokens: 1000,
  completionTokens: 500,
  totalTokens: 1500,
});

console.assert(result.creditCost === 0.00420, 'Credit calculation failed');
console.assert(result.providerCostUSD === 0.00280, 'Provider cost calculation failed');
```

## Error Handling

```typescript
import { deductCredits } from '~/lib/.server/credits';

const result = await deductCredits({
  userId: user.id,
  amount: 1000, // More than user has
  type: 'deduction',
  description: 'Test',
}, env);

if (!result.success) {
  console.error('Deduction failed:', result.error);
  // Error: "Insufficient credits. You have 400 credits remaining, but need 1000 credits."
}
```

## Logging

The module logs to console with `[CREDITS]` prefix:

```
[CREDITS] Calculation: { model: 'anthropic/claude-3.5-haiku', ... }
[CREDITS] Deducted 0.004200 credits from user abc-123
[CREDITS] New balance: 399.995800 credits
```

## Documentation

- Full system docs: `/docs/CREDIT_SYSTEM.md`
- Setup guide: `/docs/CREDIT_SYSTEM_SETUP.md`
- Flow diagrams: `/docs/CREDIT_SYSTEM_FLOW.md`
- Quick reference: `/docs/CREDIT_SYSTEM_QUICK_REFERENCE.md`

## Support

For issues or questions:
1. Check console logs for `[CREDITS]` prefix
2. Verify database migration applied
3. Test API endpoint: `GET /api/credits/balance`
4. Review documentation in `/docs/`

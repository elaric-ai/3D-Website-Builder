// see https://docs.anthropic.com/en/docs/about-claude/models
// NOTE: Keep this under your OpenRouter key's per-request credit limit.
// The continuation logic (MAX_RESPONSE_SEGMENTS) handles large responses across multiple segments.
// Formula: MAX_TOKENS * output_cost_per_token must be < your key's credit limit per request.
// At $0.60/1M output tokens for gemini-2.5-flash: 32000 tokens = ~$0.0192 per segment
// Increased to 32000 to support large HTML generation (3D scroll websites with embedded CSS/JS)
export const MAX_TOKENS = 32000;

// limits the number of model responses that can be returned in a single request
export const MAX_RESPONSE_SEGMENTS = 10; // 10 segments × 16k tokens = up to 160k tokens total

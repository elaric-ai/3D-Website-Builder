/**
 * AI-Based Intent Classifier
 * Uses a fast, cheap LLM to detect user intent
 */

import { generateText } from 'ai';
import { getOpenRouterModel } from './llm/model';
import { getAPIKey } from './llm/api-key';

export interface IntentResult {
  needsWebSearch: boolean;
  needsImages: boolean;
  imageQuery?: string;
  confidence: number;
  reasoning?: string;
}

/**
 * Classify user intent using AI
 * Fast and cheap - uses Haiku or similar small model
 */
export async function classifyIntent(
  query: string,
  conversationContext: string[],
  env: Env
): Promise<IntentResult> {
  const startTime = Date.now();
  
  console.log('[INTENT-CLASSIFIER] 🤖 Analyzing query:', query.substring(0, 100));
  
  try {
    // Check if API key is available
    const apiKey = getAPIKey(env);
    if (!apiKey) {
      console.warn('[INTENT-CLASSIFIER] ⚠️ No API key found, using fallback classification');
      return fallbackClassification(query, conversationContext);
    }
    
    // Use fast, cheap model for classification
    const model = getOpenRouterModel(
      apiKey,
      'anthropic/claude-3-haiku' // Fast and cheap
    );
    
    const prompt = `You are an intent classifier. Analyze the user's query and determine:
1. Does it need web search? (current info, facts, documentation, products, news, etc.)
2. Does it need images? (user asking for photos/images/pictures)
3. If images needed, what's the search query?

User Query: "${query}"

Recent Conversation Context:
${conversationContext.slice(-3).join('\n')}

Respond in JSON format:
{
  "needsWebSearch": boolean,
  "needsImages": boolean,
  "imageQuery": "string or null",
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation"
}

Examples:
- "tell me about iphone 17" → needsWebSearch: true, needsImages: false
- "show me cat pictures" → needsWebSearch: false, needsImages: true, imageQuery: "cats"
- "create app with puppy images" → needsWebSearch: false, needsImages: true, imageQuery: "puppies"
- "also 5 dogs" (in image conversation) → needsWebSearch: false, needsImages: true, imageQuery: "dogs"
- "what's the latest react version" → needsWebSearch: true, needsImages: false
- "how to center a div" → needsWebSearch: true, needsImages: false
- "build a todo app" → needsWebSearch: false, needsImages: false

Respond ONLY with valid JSON, no other text.`;

    const result = await generateText({
      model,
      prompt,
      maxTokens: 200,
      temperature: 0.1, // Low temperature for consistent classification
    });
    
    const duration = Date.now() - startTime;
    
    // Parse JSON response
    const text = result.text.trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    
    if (!jsonMatch) {
      console.error('[INTENT-CLASSIFIER] ❌ Failed to parse JSON:', text);
      return fallbackClassification(query, conversationContext);
    }
    
    const intent: IntentResult = JSON.parse(jsonMatch[0]);
    
    console.log('[INTENT-CLASSIFIER] ✅ Classification complete in', duration, 'ms');
    console.log('[INTENT-CLASSIFIER] 📊 Result:', {
      needsWebSearch: intent.needsWebSearch,
      needsImages: intent.needsImages,
      imageQuery: intent.imageQuery,
      confidence: intent.confidence,
    });
    console.log('[INTENT-CLASSIFIER] 💭 Reasoning:', intent.reasoning);
    
    return intent;
  } catch (error) {
    console.error('[INTENT-CLASSIFIER] ❌ Error during AI classification:', error instanceof Error ? error.message : String(error));
    console.error('[INTENT-CLASSIFIER] ⚠️ Falling back to keyword-based classification');
    return fallbackClassification(query, conversationContext);
  }
}

/**
 * Fallback to keyword-based classification if AI fails
 */
function fallbackClassification(query: string, context: string[]): IntentResult {
  console.log('[INTENT-CLASSIFIER] ⚠️ Using fallback keyword-based classification');
  
  const lowerQuery = query.toLowerCase();
  
  // Web search keywords
  const webKeywords = [
    'latest', 'current', 'recent', 'new', 'tell me about', 'what is',
    'how to', 'iphone', 'samsung', 'product', 'release', 'version',
    'documentation', 'docs', 'api', 'tutorial', 'guide',
  ];
  
  // Image keywords
  const imageKeywords = [
    'image', 'images', 'photo', 'photos', 'picture', 'pictures',
    'pic', 'pics', 'show me', 'visual',
  ];
  
  const needsWebSearch = webKeywords.some(kw => lowerQuery.includes(kw));
  const needsImages = imageKeywords.some(kw => lowerQuery.includes(kw));
  
  // Extract image query if needed
  let imageQuery: string | undefined;
  if (needsImages) {
    const match = lowerQuery.match(/(?:images?|photos?|pictures?)\s+(?:of|with)\s+([^.,!?]+)/i);
    imageQuery = match ? match[1].trim() : undefined;
  }
  
  return {
    needsWebSearch,
    needsImages,
    imageQuery,
    confidence: 0.6, // Lower confidence for fallback
    reasoning: 'Fallback keyword-based classification',
  };
}

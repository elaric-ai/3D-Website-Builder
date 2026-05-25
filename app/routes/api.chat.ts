import { type ActionFunctionArgs } from '@remix-run/cloudflare';
import type { Messages, StreamingOptions } from '~/lib/.server/llm/stream-text';

export async function action(args: ActionFunctionArgs) {
  return chatAction(args);
}

/**
 * Cloud tools (database/Supabase/auth) are not used in this platform.
 * Always returns false — all features use streamText directly.
 */
function needsCloudTools(_messages: Messages): boolean {
  return false;
}

async function chatAction({ context, request }: ActionFunctionArgs) {
  // ── PLAN GATE ────────────────────────────────────────────────────────────────
  // Block users with no active subscription before doing any work.
  try {
    const { getCurrentUser } = await import('~/lib/.server/auth.server');
    const { getCreditBalance } = await import('~/lib/.server/credits/balance');
    const { user } = await getCurrentUser(request, context.cloudflare.env);

    if (user) {
      const balance = await getCreditBalance(user.id, context.cloudflare.env);
      const plan = balance?.plan ?? 'free';

      if (plan === 'free') {
        return new Response(
          JSON.stringify({
            error: 'no_active_plan',
            message: 'You need an active plan to use Elaric AI. Please visit the Plans page to get started.',
          }),
          {
            status: 402,
            headers: { 'Content-Type': 'application/json' },
          }
        );
      }

      if (balance && balance.remainingCredits <= 0) {
        return new Response(
          JSON.stringify({
            error: 'insufficient_credits',
            message: `You've used all your credits for this month. Your credits reset on the 1st of next month, or you can upgrade your plan.`,
          }),
          {
            status: 402,
            headers: { 'Content-Type': 'application/json' },
          }
        );
      }
    }
  } catch (planCheckError) {
    // Don't block the request if the plan check itself fails — log and continue
    console.error('[CHAT] Plan check error:', planCheckError);
  }
  // ── END PLAN GATE ────────────────────────────────────────────────────────────

  // Import server-only modules
  const { MAX_RESPONSE_SEGMENTS, MAX_TOKENS } = await import('~/lib/.server/llm/constants');
  const { CONTINUE_PROMPT } = await import('~/lib/.server/llm/prompts');
  const { streamText } = await import('~/lib/.server/llm/stream-text');
  
  const { messages, projectId, autonomousMode, projectType, skillsContext } = await request.json<{ 
    messages: Messages; 
    projectId?: string;
    autonomousMode?: boolean;
    projectType?: 'ecommerce' | 'custom' | null;
    skillsContext?: string;
  }>();

  // Log to help debug
  console.log('[CHAT-API] ==========================================');
  console.log('[CHAT-API] New chat request received');
  console.log('[CHAT-API] Project Type:', projectType || 'none');
  console.log('[CHAT-API] Autonomous Mode:', autonomousMode ? '✅ ENABLED' : '❌ DISABLED');
  console.log('[CHAT-API] ==========================================');

  // --- Server-side @skill: mention resolution ---
  // Parse @skill:slug from the last user message and fetch skill content from DB.
  // This is more reliable than client-side state (avoids React async state timing issues).
  let resolvedSkillsContext = skillsContext || '';
  try {
    const lastMsg = messages[messages.length - 1];
    const msgText = lastMsg?.role === 'user' && typeof lastMsg.content === 'string'
      ? lastMsg.content
      : '';
    const slugMatches = [...msgText.matchAll(/@skill:([\w-]+)/g)].map(m => m[1]);

    if (slugMatches.length > 0) {
      console.log('[CHAT-API] 🎯 @skill mentions found:', slugMatches);
      const { getCurrentUser } = await import('~/lib/.server/auth.server');
      const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
      const { user } = await getCurrentUser(request, context.cloudflare.env);

      if (user) {
        const db = createPlatformAdminClient(context.cloudflare.env);
        const { data: skills } = await db
          .from('user_skills')
          .select('name, description, content, slug')
          .eq('user_id', user.id)
          .in('slug', slugMatches);

        if (skills && skills.length > 0) {
          resolvedSkillsContext = '\n\n## 🎯 ACTIVE SKILLS\nThe user has activated the following skills. Follow these guidelines carefully:\n\n';
          for (const skill of skills) {
            resolvedSkillsContext += `### ${skill.name}\n`;
            if (skill.description) resolvedSkillsContext += `_${skill.description}_\n\n`;
            resolvedSkillsContext += `${skill.content}\n\n---\n\n`;
          }
          console.log(`[CHAT-API] ✅ Injected ${skills.length} skill(s):`, skills.map(s => s.slug));
        }
      }
    }
  } catch (err) {
    console.error('[CHAT-API] Failed to resolve @skill mentions:', err);
  }
  
  // Get last user message for intent classification and attachment processing
  let lastUserMessage = messages[messages.length - 1];
  
  // Process attachments if present in the last user message
  if (lastUserMessage && lastUserMessage.role === 'user' && (lastUserMessage as any).experimental_attachments) {
    const attachments = (lastUserMessage as any).experimental_attachments;
    console.log('[CHAT-API] 📎 Attachments detected:', attachments.length);
    
    try {
      const { buildContextWithAttachments } = await import('~/lib/.server/llm/context-builder');
      const { getModelCapabilities } = await import('~/lib/.server/llm/model-capabilities');
      
      const modelId = context.cloudflare.env.OPENROUTER_MODEL || 'anthropic/claude-3.5-haiku';
      const capabilities = getModelCapabilities(modelId);
      
      console.log('[CHAT-API] 🤖 Model:', modelId);
      console.log('[CHAT-API] 👁️ Vision support:', capabilities.supportsVision);
      
      // Build context with attachments
      const contextResult = await buildContextWithAttachments({
        userPrompt: typeof lastUserMessage.content === 'string' ? lastUserMessage.content : '',
        attachments: attachments.map((att: any) => ({
          id: att.url,
          userId: '',
          chatId: '',
          fileName: att.name,
          fileType: att.contentType?.startsWith('image/') ? 'image' : 'file',
          mimeType: att.contentType,
          fileSize: 0,
          storageUrl: att.url,
          storageKey: '',
          thumbnailUrl: att.url,
          signedUrl: att.url,
          tokenCount: null,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        })),
        model: modelId,
      });
      
      console.log('[CHAT-API] 📊 Context built:');
      console.log('[CHAT-API]   - Total tokens:', contextResult.totalTokens);
      console.log('[CHAT-API]   - Processed attachments:', contextResult.processedAttachments?.length || 0);
      console.log('[CHAT-API]   - Warnings:', contextResult.warnings?.length || 0);
      
      if (contextResult.warnings && contextResult.warnings.length > 0) {
        console.log('[CHAT-API] ⚠️ Warnings:', contextResult.warnings);
      }
      
      // Replace the last user message with the enhanced multimodal message
      if (contextResult.messages && contextResult.messages.length > 0) {
        const enhancedMessage = contextResult.messages[0];
        
        // Validate the message content
        if (Array.isArray(enhancedMessage.content)) {
          // Filter out any undefined or invalid content items
          enhancedMessage.content = enhancedMessage.content.filter((item: any) => 
            item && item.type && (item.text || item.image_url)
          );
        }
        
        messages[messages.length - 1] = enhancedMessage;
        lastUserMessage = messages[messages.length - 1];
        console.log('[CHAT-API] ✅ Message enhanced with attachments');
        console.log('[CHAT-API] 📝 Content items:', Array.isArray(enhancedMessage.content) ? enhancedMessage.content.length : 'string');
      }
    } catch (error) {
      console.error('[CHAT-API] ❌ Error processing attachments:', error);
      // Continue without attachments if processing fails
    }
  }
  const userQuery = lastUserMessage && lastUserMessage.role === 'user' 
    ? (typeof lastUserMessage.content === 'string' ? lastUserMessage.content : '')
    : '';
  
  // AI-Based Intent Classification (if autonomous mode enabled)
  let intentResult = null;
  if (autonomousMode && userQuery) {
    try {
      const { classifyIntent } = await import('~/lib/.server/intent-classifier');
      const conversationContext = messages
        .slice(-6)
        .map(m => `${m.role}: ${typeof m.content === 'string' ? m.content : ''}`);
      
      console.log('[CHAT] 🤖 Running AI intent classification...');
      intentResult = await classifyIntent(userQuery, conversationContext, context.cloudflare.env);
    } catch (error) {
      console.error('[CHAT] ❌ Intent classification error:', error);
    }
  }

  // PHASE 3: Ecommerce Intent Detection
  let ecommerceContext = '';
  // Check for ecommerce intent even if projectType is not set yet
  if (userQuery && (projectType === 'ecommerce' || projectType === null)) {
    try {
      const { detectEcommerceIntent, extractNiche, generateCloneCommand } = await import('~/lib/ecommerce/workflow-manager');
      
      if (detectEcommerceIntent(userQuery)) {
        const niche = extractNiche(userQuery);
        console.log('[CHAT] 🛍️ Ecommerce intent detected!');
        console.log('[CHAT] 📦 Niche:', niche || 'general');
        console.log('[CHAT] 🔧 Project Type was:', projectType, '- injecting ecommerce context');
        
        // Inject ecommerce context for AI - SIMPLIFIED 2-PHASE WORKFLOW
        ecommerceContext = `
[ECOMMERCE AUTOMATION - SIMPLIFIED WORKFLOW]
- Niche: ${niche || 'general'}
- Project ID: ${projectId}

🚨🚨🚨 CRITICAL: 2-PHASE PROCESS 🚨🚨🚨

PHASE 1: CLONE THE TEMPLATE (ALREADY DONE)
   - The template has been cloned successfully
   - 328 files are now in the workspace
   - DO NOT clone again

PHASE 2: GENERATE CUSTOMIZATION ARTIFACTS (DO THIS NOW)
   - Generate customization artifacts for the ${niche || 'general'} niche
   - DO NOT call any tools (list_files, read_file, etc.)
   - DO NOT try to read files from the workspace
   - Use your knowledge of the template structure to generate customizations
   - Focus on: tailwind.config.ts, lib/fonts.ts, app/globals.css, components/shared/navbar.tsx, components/shared/footer.tsx, components/shared/product-card.tsx
   
🚨 CRITICAL: Generate artifacts directly without reading files first!

The template is a Next.js 14 ecommerce store with:
- Tailwind CSS for styling
- Google Fonts (currently using Lufga, Satoshi)
- Supabase for backend
- Full cart, wishlist, quick view functionality
- Product cards with hover effects
- Responsive navigation with search
- Hero slider with Swiper
- Tabbed product grid

YOUR TASK: Generate ONE SINGLE artifact with customized files for ${niche || 'general'}:

<boltArtifact id="ecommerce-customization" title="Fashion Store Customization">
  <boltAction type="file" filePath="tailwind.config.ts">
    // Update colors for ${niche || 'general'} aesthetic
    // Keep all existing structure, only modify color values
  </boltAction>
  
  <boltAction type="file" filePath="lib/fonts.ts">
    // Import ${niche || 'general'}-appropriate Google Fonts
  </boltAction>
  
  <boltAction type="file" filePath="app/globals.css">
    // Update CSS variables for ${niche || 'general'} theme
    // Keep all existing selectors and structure
  </boltAction>
  
  <boltAction type="file" filePath="components/shared/navbar.tsx">
    // Update logo text and styling for ${niche || 'general'}
    // Keep ALL imports, hooks, handlers, state management
  </boltAction>
  
  <boltAction type="file" filePath="components/shared/footer.tsx">
    // Update store name and branding for ${niche || 'general'}
    // Keep ALL existing functionality
  </boltAction>
  
  <boltAction type="file" filePath="components/shared/product-card.tsx">
    // Update styling for ${niche || 'general'} products
    // Keep ALL imports, hooks (useCart, useWishlist, useQuickView), handlers
  </boltAction>
</boltArtifact>

🚨 IMPORTANT:
- Generate the artifact NOW
- DO NOT call list_files or read_file tools
- DO NOT say "let me read the files first"
- Just generate the customization artifacts directly
- Use your knowledge of typical Next.js/Tailwind patterns
`;
      }
    } catch (error) {
      console.error('[CHAT] ❌ Ecommerce detection error:', error);
    }
  }
  
  // Autonomous Web Research (if intent says we need it)
  let webResearchContext = '';
  if (autonomousMode && intentResult?.needsWebSearch) {
    console.log('[CHAT] 🌐 Intent classifier says: NEEDS WEB SEARCH');
    try {
      const { createUnifiedWebResearch } = await import('~/lib/.server/web-research/unified-service');
      const unifiedWebResearch = createUnifiedWebResearch(context.cloudflare.env);
      
      console.log('[CHAT] 📝 User query:', userQuery.substring(0, 100));
      
      // Enhance query with conversation context for follow-up questions
      const enhancedQuery = unifiedWebResearch.enhanceQueryWithContext(userQuery, messages);
      if (enhancedQuery !== userQuery) {
        console.log('[CHAT] 🔍 Enhanced query:', enhancedQuery.substring(0, 150));
      }
      
      // Try fast search first (Tavily - 2-3 seconds)
      const result = await Promise.race([
        unifiedWebResearch.research(enhancedQuery),
        new Promise<null>((resolve) => setTimeout(() => {
          console.log('[CHAT] ⏱️ Research timeout (10s) - continuing without web data');
          resolve(null);
        }, 10000)) // 10 second timeout (enough for Tavily, not for TinyFish)
      ]);
      
      if (result && result.success) {
        webResearchContext = unifiedWebResearch.formatForContext(result);
        console.log('[CHAT] ✅ Web research completed via', result.source, 'in', result.duration, 'ms');
        console.log('[CHAT] 📦 Context injected:', webResearchContext.length, 'characters');
      } else if (result) {
        console.log('[CHAT] ⚠️ Web research failed:', result.error);
      } else {
        console.log('[CHAT] ⏱️ Research timed out - AI will use training data');
      }
    } catch (error) {
      console.error('[CHAT] ❌ Web research error:', error);
      // Silently fail - don't break chat
    }
  } else if (autonomousMode) {
    console.log('[CHAT] 🔒 Intent classifier says: NO WEB SEARCH NEEDED');
  } else {
    console.log('[CHAT] 🔒 Autonomous mode DISABLED - skipping web research');
  }
  
  // Unsplash Image Search (use AI intent if available, fallback to pattern matching)
  let imageContext = '';

  /**
   * Lightweight AI keyword extractor — calls OpenRouter directly (no skills, no tools, no overhead).
   * Accepts optional conversation context so follow-up requests like "add more images" work correctly.
   * Returns 3 distinct Unsplash search queries (one per website section type), or null on failure.
   * Each query is a 2-4 word phrase targeting a different visual angle of the theme.
   */
  async function extractKeywordsWithAI(prompt: string, env: Env, conversationContext?: string): Promise<string | null> {
    try {
      const envAny = env as any;
      const apiKey = envAny.OPENROUTER_API_KEY_1
        || envAny.OPENROUTER_API_KEY_2
        || envAny.OPENROUTER_API_KEY_3
        || envAny.OPENROUTER_API_KEY_4
        || envAny.OPENROUTER_API_KEY_5
        || envAny.OPENROUTER_API_KEY;
      const model = envAny.OPENROUTER_MODEL || 'anthropic/claude-3.5-haiku';
      if (!apiKey) {
        console.warn('[CHAT] ⚠️ No API key available for keyword extraction');
        return null;
      }

      const contextBlock = conversationContext
        ? `\nConversation context:\n${conversationContext}\n`
        : '';

      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: `I am building an HTML website and need stock photos from Unsplash for different sections.
${contextBlock}
Website prompt: "${prompt.substring(0, 500)}"

Give me exactly 3 search queries for Unsplash — one for each of these section types:
1. HERO/BACKGROUND: A dramatic, wide-angle scene that captures the overall theme
2. GALLERY/FEATURES: Close-up or detail shots showing specific elements of the theme  
3. LIFESTYLE/CONTEXT: People or environments that show the theme in real-world use

Rules:
- Each query must be 2-4 words, specific and visual
- Queries must be different from each other (different angles of the same theme)
- Return ONLY the 3 queries, one per line, no labels or numbers

Example for "luxury yacht website":
luxury yacht ocean
yacht interior cabin
sailing lifestyle sunset

Example for "tech startup SaaS":
modern office workspace
developer coding laptop
team collaboration meeting

Queries:`,
            },
          ],
          max_tokens: 40,
          temperature: 0,
          stream: false,
        }),
      });

      if (!response.ok) return null;
      const data = await response.json() as any;
      const raw = data.choices?.[0]?.message?.content?.trim().toLowerCase();
      if (!raw || raw.length < 3) return null;

      // Parse the 3 lines — filter out empty lines and take up to 3
      const queries = raw
        .split('\n')
        .map((q: string) => q.trim().replace(/^[\d\.\-\*]+\s*/, '')) // strip any numbering
        .filter((q: string) => q.length > 2)
        .slice(0, 3);

      if (queries.length === 0) return null;

      // Return as pipe-separated string so callers can split on '|'
      const result = queries.join('|');
      console.log('[CHAT] ✅ AI extracted queries:', queries);
      return result;
    } catch (err) {
      console.error('[CHAT] ❌ AI keyword extraction failed:', err);
      return null;
    }
  }
  
  // Check if AI intent classifier detected image need
  if (intentResult?.needsImages && intentResult.imageQuery) {
    console.log('[CHAT] 🖼️ Intent classifier detected image request:', intentResult.imageQuery);
    
    try {
      const { searchPhotos } = await import('~/lib/.server/unsplash/client');

      // Run multi-query search for intent-classified requests too
      const queries = intentResult.imageQuery.split('|').map((q: string) => q.trim()).filter(Boolean);
      const photosPerQuery = queries.length > 1 ? 5 : 10;

      const results = await Promise.allSettled(
        queries.map((q: string) => searchPhotos(q, photosPerQuery))
      );

      const seen = new Set<string>();
      const allPhotos: any[] = [];
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') {
          r.value.forEach(p => {
            if (!seen.has(p.url)) {
              seen.add(p.url);
              allPhotos.push({ ...p, _query: queries[i] });
            }
          });
        }
      });
      
      if (allPhotos.length > 0) {
        console.log('[CHAT] ✅ Found', allPhotos.length, 'Unsplash photos from', queries.length, 'queries');
        
        imageContext = `
<unsplash_images queries="${queries.join(', ')}">
Here are ${allPhotos.length} Unsplash photos across ${queries.length} visual categories (CORS-enabled):

${allPhotos.map((p, i) => `${i + 1}. [${p._query}] ${p.url}\n   Alt: ${p.alt}\n   By: ${p.photographer}`).join('\n\n')}

🚨 CRITICAL: Use these EXACT URLs - they work in WebContainer (CORS-enabled)!
- HARDCODE these URLs in your code — do NOT use placeholder URLs
- Choose the most visually appropriate image for each section

Example:
const images = [
${allPhotos.slice(0, 6).map(p => `  { url: "${p.url}", alt: "${p.alt}", by: "${p.photographer}" },`).join('\n')}
];
</unsplash_images>
`;
        console.log('[CHAT] 📦 Unsplash context ready');
      }
    } catch (error) {
      console.error('[CHAT] ❌ Unsplash error:', error);
    }
  } else {
    // Fallback to pattern-based image detection
    const lastUserMsg = messages[messages.length - 1];
    if (lastUserMsg && lastUserMsg.role === 'user') {
      const userQuery = typeof lastUserMsg.content === 'string' ? lastUserMsg.content : '';
      const lowerQuery = userQuery.toLowerCase();

      // Detect if user is requesting a website/landing page (including 3D workflow)
      const websiteKeywords = [
        'website', 'landing page', 'web page', 'site', 'homepage',
        'portfolio', 'blog', 'ecommerce', 'store', 'shop',
        'scroll-driven', '3d animated' // Include 3D workflow keywords
      ];
      
      const isWebsiteRequest = websiteKeywords.some(keyword => lowerQuery.includes(keyword));
      
      // Solid intent detection: Check if query is asking for images
      const imageKeywords = [
        'image', 'images', 'photo', 'photos', 'picture', 'pictures',
        'pic', 'pics', 'img', 'imgs', 'visual', 'visuals'
      ];
      
      const hasImageKeyword = imageKeywords.some(keyword => lowerQuery.includes(keyword));
      
      // If no explicit image keyword, check conversation context
      // Look at previous messages to see if we're in an image request conversation
      let isImageConversation = false;
      if (!hasImageKeyword && messages.length > 2) {
        // Check last 3 user messages for image keywords
        const recentUserMessages = messages
          .slice(-6) // Last 6 messages (3 exchanges)
          .filter(m => m.role === 'user')
          .map(m => typeof m.content === 'string' ? m.content.toLowerCase() : '');
        
        isImageConversation = recentUserMessages.some(msg => 
          imageKeywords.some(keyword => msg.includes(keyword))
        );
      }
      
      // Extract image query if this is an image request
      let imageQuery = '';
      
      // Build a short conversation summary so AI keyword extractor has context
      const conversationSummary = messages
        .slice(-6)
        .filter(m => m.role === 'user')
        .map(m => typeof m.content === 'string' ? m.content.substring(0, 200) : '')
        .filter(Boolean)
        .join(' | ')
        .substring(0, 400);

      // ── PRIORITY 1: 3D WORKFLOW ──────────────────────────────────────────────
      // Must run FIRST — 3D prompts contain words like "background image" which
      // would otherwise trigger the explicit image path with wrong keywords.
      const is3DWorkflow = /(?:3d scroll|scroll-driven 3d animated|build a 3d scroll)\s*website for:/i.test(lowerQuery);

      if (is3DWorkflow) {
        const themeMatch = lowerQuery.match(/(?:3d scroll|scroll-driven 3d animated|build a 3d scroll)?\s*website for:\s*["']([^"']+)["']/i);
        if (themeMatch) {
          // Strip frame URLs — keep only the original user prompt
          let rawTheme = themeMatch[1].trim()
            .split(/\.\s*use these/i)[0]
            .split(/\.\s*video:/i)[0]
            .trim();

          console.log('[CHAT] 🎬 3D workflow detected. Extracting keywords from:', rawTheme.substring(0, 150) + (rawTheme.length > 150 ? '...' : ''));
          imageQuery = await extractKeywordsWithAI(rawTheme, context.cloudflare.env)
            ?? rawTheme.split(/\s+/).slice(0, 3).join(' ').toLowerCase();
        }
      }

      // ── PRIORITY 2: OTHER WEBSITE REQUESTS ──────────────────────────────────
      else if (isWebsiteRequest) {
        console.log('[CHAT] 🌐 Website request detected. Extracting theme keywords using AI...');
        imageQuery = await extractKeywordsWithAI(userQuery, context.cloudflare.env, conversationSummary) ?? '';
      }

      // ── PRIORITY 3: EXPLICIT IMAGE REQUESTS ─────────────────────────────────
      // Only runs when NOT a 3D workflow or website request
      else if (hasImageKeyword || isImageConversation) {
        console.log('[CHAT] 🖼️ Explicit image request detected, using AI to extract keywords...');
        imageQuery = await extractKeywordsWithAI(userQuery, context.cloudflare.env, conversationSummary) ?? '';
        
        // Fallback to pattern matching if AI returns nothing
        if (!imageQuery) {
          console.log('[CHAT] ⚠️ AI extraction returned empty, falling back to pattern matching');
          let match = lowerQuery.match(/(?:images?|photos?|pictures?|pics?)\s+(?:of|with|showing|about)\s+([^.,!?]+)/i);
          if (match) imageQuery = match[1].trim();
          
          if (!imageQuery) {
            match = lowerQuery.match(/(\d+\s+)?([a-z\s]+?)\s+(?:images?|photos?|pictures?|pics?)/i);
            if (match) imageQuery = match[2].trim();
          }
          
          if (!imageQuery) {
            match = lowerQuery.match(/(?:show|give|provide|get|find|fetch|need|want)\s+(?:me\s+)?(?:the\s+)?(?:some\s+)?(\d+\s+)?([a-z\s]+?)(?:\s+(?:images?|photos?|pictures?|pics?))?$/i);
            if (match && match[2]) imageQuery = match[2].trim();
          }
          
          if (!imageQuery && isImageConversation) {
            match = lowerQuery.match(/(?:also|and|plus)?\s*(\d+)\s+([a-z\s]+)/i);
            if (match && match[2]) imageQuery = match[2].trim();
          }
          
          if (!imageQuery && isImageConversation && lowerQuery.length < 30) {
            const cleanQuery = lowerQuery
              .replace(/\b(also|and|plus|the|a|an|some|more|need|want|show|give|me)\b/gi, '')
              .replace(/\d+/g, '')
              .trim();
            if (cleanQuery.length > 2 && /^[a-z\s]+$/i.test(cleanQuery)) imageQuery = cleanQuery;
          }
        }
      }
      if (imageQuery) {
        console.log('[CHAT] 🖼️ Final image queries for Unsplash:', imageQuery);
        
        try {
          const { searchPhotos } = await import('~/lib/.server/unsplash/client');

          // imageQuery may be pipe-separated (multiple queries from AI extractor)
          // Run all searches in parallel, 5 photos each, then merge & deduplicate
          const queries = imageQuery.split('|').map(q => q.trim()).filter(Boolean);
          const photosPerQuery = queries.length > 1 ? 5 : 10;

          const results = await Promise.allSettled(
            queries.map(q => searchPhotos(q, photosPerQuery))
          );

          // Merge results, deduplicate by URL
          const seen = new Set<string>();
          const allPhotos: any[] = [];
          results.forEach((r, i) => {
            if (r.status === 'fulfilled') {
              console.log(`[CHAT] ✅ Query "${queries[i]}": ${r.value.length} photos`);
              r.value.forEach(p => {
                if (!seen.has(p.url)) {
                  seen.add(p.url);
                  allPhotos.push({ ...p, _query: queries[i] });
                }
              });
            } else {
              console.warn(`[CHAT] ⚠️ Query "${queries[i]}" failed:`, r.reason);
            }
          });
          
          if (allPhotos.length > 0) {
            console.log('[CHAT] ✅ Total unique Unsplash photos:', allPhotos.length, 'from', queries.length, 'queries');
            
            imageContext = `
<unsplash_images queries="${queries.join(', ')}">
Here are ${allPhotos.length} Unsplash photos across ${queries.length} visual categories (CORS-enabled):

${allPhotos.map((p, i) => `${i + 1}. [${p._query}] ${p.url}\n   Alt: ${p.alt}\n   By: ${p.photographer}`).join('\n\n')}

🚨 CRITICAL: Use these EXACT URLs - they work in WebContainer (CORS-enabled)!
- HARDCODE these URLs in your code — do NOT use placeholder URLs
- Choose the most visually appropriate image for each section
- Images are grouped by category: ${queries.map((q, i) => `"${q}" (photos ${i * photosPerQuery + 1}-${Math.min((i + 1) * photosPerQuery, allPhotos.length)})`).join(', ')}

Example:
const images = [
${allPhotos.slice(0, 6).map(p => `  { url: "${p.url}", alt: "${p.alt}", by: "${p.photographer}" },`).join('\n')}
];
</unsplash_images>
`;
            console.log('[CHAT] 📦 Unsplash context ready');
          }
        } catch (error) {
          console.error('[CHAT] ❌ Unsplash error:', error);
        }
      }
    }
  }
  
  // Detect if cloud tools are needed
  const enableCloudTools = needsCloudTools(messages);
  
  console.log('[CHAT] Cloud tools enabled:', enableCloudTools);
  if (enableCloudTools) {
    console.log('[CHAT] 🔧 Tools will be available including generate_image');
  }
  console.log('[CHAT] Project ID:', projectId);

  // CRITICAL FIX: Use Agentic Loop for ALL tool-based requests
  // The AI SDK's streamText() doesn't properly handle multi-step tool execution
  // It closes the stream after the first tool call, preventing iteration
  // The Agentic Loop implements ReAct pattern with proper streaming
  
  // Select workflow pattern based on request type
  const { getWorkflowConfig } = await import('~/lib/.server/llm/workflow-selector');
  const { pattern, reason, config } = getWorkflowConfig(messages);
  console.log(`[CHAT] 🎯 Workflow pattern: ${pattern} - ${reason}`);
  
  if (enableCloudTools) {
    console.log('[CHAT] 🔄 Using agentic loop for multi-step tool execution');
    
    try {
      console.log('[CHAT] Importing agentic loop module...');
      const agenticLoopModule = await import('../lib/.server/llm/agentic-loop');
      console.log('[CHAT] Module imported. Exports:', Object.keys(agenticLoopModule));
      const { runAgenticLoop } = agenticLoopModule;
      
      if (!runAgenticLoop) {
        console.error('[CHAT] ERROR: runAgenticLoop not found. Available exports:', Object.keys(agenticLoopModule));
        throw new Error('runAgenticLoop not exported from agentic-loop module');
      }
      
      console.log('[CHAT] runAgenticLoop found, type:', typeof runAgenticLoop);
      const { convertToolsToOpenAIFormat } = await import('../lib/.server/llm/tools-converter');
      const { getOpenRouterModel } = await import('../lib/.server/llm/model');
      const {
        handleEnableCloud,
        handleEnableCloudWithTable,
        handleCreateTable,
        handleRunSQL,
        handleCreateStorageBucket,
        handleCreateAuthUser,
        handleListTables,
        handleGetTableData,
        handleGetTableSchema,
        handleCloneRepo,
        handleGenerateImage,
        handleGenerateVideoFrames,
        handleExtractVideoFrames,
      } = await import('../lib/.server/llm/tools/cloud-handlers');
      
      const toolHandlers: Record<string, (args: any) => Promise<any>> = {
        enable_cloud: (args) => handleEnableCloud({ ...args, boltProjectId: projectId }, context.cloudflare.env),
        enable_cloud_with_table: (args) => handleEnableCloudWithTable({ ...args, boltProjectId: projectId }, context.cloudflare.env),
        create_table: (args) => handleCreateTable(args, context.cloudflare.env),
        run_sql: (args) => handleRunSQL(args, context.cloudflare.env),
        create_storage_bucket: (args) => handleCreateStorageBucket(args, context.cloudflare.env),
        create_auth_user: (args) => handleCreateAuthUser(args, context.cloudflare.env),
        list_tables: (args) => handleListTables(args, context.cloudflare.env),
        get_table_data: (args) => handleGetTableData(args, context.cloudflare.env),
        get_table_schema: (args) => handleGetTableSchema(args, context.cloudflare.env),
        clone_repo: (args) => handleCloneRepo(args),
        generate_image: (args) => handleGenerateImage(args, context.cloudflare.env, request),
        generate_video_frames: (args) => handleGenerateVideoFrames(args, context.cloudflare.env, request),
        extract_video_frames: (args) => handleExtractVideoFrames(args, context.cloudflare.env, request, projectId),
      };
      
      // Create the language model object
      const modelName = context.cloudflare.env.OPENROUTER_MODEL || 'anthropic/claude-3.5-sonnet';
      const apiKey = context.cloudflare.env.OPENROUTER_API_KEY;
      const model = getOpenRouterModel(apiKey, modelName);
      
      const encoder = new TextEncoder();
      const agenticStream = new ReadableStream({
        async start(controller) {
          try {
            let fullText = '';
            
            const result = await runAgenticLoop({
              provider: 'openrouter',
              messages,
              model,
              systemPrompt: (await import('../lib/.server/llm/prompts')).getCloudSystemPrompt(),
              tools: convertToolsToOpenAIFormat(),
              toolHandlers,
              maxIterations: 10,
              testMode: context.cloudflare.env.AGENTIC_TEST_MODE === 'true',
              onText: (text: string) => {
                fullText += text;
                // Only send text if it's not empty and not just whitespace
                if (text.trim()) {
                  // Send as data stream format (compatible with useChat)
                  // Format: 0:"text chunk"\n
                  const chunk = `0:${JSON.stringify(text)}\n`;
                  controller.enqueue(encoder.encode(chunk));
                }
              },
              onToolCall: (toolName: string, args: any) => {
                console.log('[AGENTIC] Tool call:', toolName, args);
              },
              onToolResult: (toolName: string, result: any) => {
                console.log('[AGENTIC] Tool result:', toolName, result);
              },
            });
            
            console.log('[AGENTIC] Complete! Iterations:', result.iterations);
            console.log('[AGENTIC] Total usage:', result.totalUsage);
            
            // TODO: Calculate and deduct credits for agentic loop
            // DISABLED FOR TESTING - Re-enable after feature is stable
            console.log('[AGENTIC] ⏭️ Credit deduction DISABLED for testing');
            console.log('[AGENTIC] Usage would cost:', {
              promptTokens: result.totalUsage.promptTokens,
              completionTokens: result.totalUsage.completionTokens,
              totalTokens: result.totalUsage.totalTokens,
            });
            
            // Don't send result.text again - it was already streamed via onText callback
            // Just send the finish chunk
            const finishChunk = `d:${JSON.stringify({
              finishReason: 'stop',
              usage: {
                promptTokens: result.totalUsage.promptTokens,
                completionTokens: result.totalUsage.completionTokens,
              },
            })}\n`;
            controller.enqueue(encoder.encode(finishChunk));
            
            controller.close();
          } catch (error) {
            console.error('[AGENTIC] Error:', error);
            controller.error(error);
          }
        },
      });
      
      return new Response(agenticStream, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          ...(projectId && { 'X-Project-ID': projectId }),
        },
      });
    } catch (error) {
      console.error('[CHAT] Agentic loop error:', error);
      // Fall through to regular streaming
    }
  }

  // Regular streaming for artifacts (no tools)
  try {
    const options: StreamingOptions = {
      // Note: toolChoice is intentionally NOT set here.
      // stream-text.ts sets it to 'auto' when tools exist, or omits it entirely
      // when there are no tools. Passing 'auto' with an empty tools object causes
      // models like Kimi K2.6 to stall waiting for a tool call that never comes.
      // Set maxSteps to allow multi-step tool execution
      // Step 1: AI calls tool
      // Step 2: Tool executes and returns result
      // Step 3: AI generates final response with tool result
      maxSteps: 5,
      
      experimental_telemetry: {
        isEnabled: true,
        functionId: 'chat-stream',
      },
      
      // Log each step to debug multi-step tool calls
      onStepFinish: async ({ text, toolCalls, toolResults, finishReason, usage }) => {
        console.log('[CHAT] ═══════════════════════════════════════════════════');
        console.log('[CHAT] Step finished:');
        console.log('[CHAT]   - Text length:', text?.length || 0);
        console.log('[CHAT]   - Text preview:', text?.substring(0, 100) || '(empty)');
        console.log('[CHAT]   - Tool calls:', toolCalls?.length || 0);
        console.log('[CHAT]   - Tool results:', toolResults?.length || 0);
        console.log('[CHAT]   - Finish reason:', finishReason);
        console.log('[CHAT]   - Usage:', usage);
        console.log('[CHAT] ═══════════════════════════════════════════════════');
      },
      
      onFinish: async ({ text: content, finishReason, usage, experimental_providerMetadata, response }) => {
        // Log usage data for debugging
        console.log('[CHAT] Usage data:', usage);
        console.log('[CHAT] Provider metadata:', experimental_providerMetadata);
        console.log('[CHAT] Response headers:', response?.headers);
        
        // Try to get exact cost from OpenRouter
        let exactCost = null;
        
        // Check if OpenRouter provided exact cost in usage
        if (usage && (usage as any).cost !== undefined) {
          exactCost = (usage as any).cost;
          console.log('[CHAT] Exact cost from OpenRouter: $' + exactCost);
        }
        
        // Calculate cost as fallback (OpenRouter current pricing as of 2024)
        if (usage && exactCost === null) {
          const model = context.cloudflare.env.OPENROUTER_MODEL || 'anthropic/claude-3-haiku';
          let cost = 0;
          
          // Pricing per 1M tokens (OpenRouter current rates)
          if (model.includes('haiku')) {
            // Claude 3.5 Haiku: $0.80 input, $4 output per 1M tokens
            cost = (usage.promptTokens * 0.80 / 1_000_000) + (usage.completionTokens * 4 / 1_000_000);
          } else if (model.includes('sonnet')) {
            // Claude 3.5 Sonnet: $3 input, $15 output per 1M tokens
            cost = (usage.promptTokens * 3 / 1_000_000) + (usage.completionTokens * 15 / 1_000_000);
          }
          
          console.log('[CHAT] Calculated cost (fallback): $' + cost.toFixed(6));
        }
        
        // Calculate and deduct credits
        if (usage) {
          // Validate usage data before processing
          if (!usage.promptTokens || !usage.completionTokens || isNaN(usage.promptTokens) || isNaN(usage.completionTokens)) {
            console.error('[CHAT] ❌ Invalid usage data - skipping credit deduction');
            console.error('[CHAT] Usage:', usage);
            return;
          }
          
          try {
            const { getCurrentUser } = await import('~/lib/.server/auth.server');
            const { calculateCredits } = await import('~/lib/.server/credits/calculator');
            const { deductCredits } = await import('~/lib/.server/credits/balance');
            
            const { user } = await getCurrentUser(request, context.cloudflare.env);
            
            if (user) {
              const model = context.cloudflare.env.OPENROUTER_MODEL || 'anthropic/claude-3-haiku';
              
              // Calculate credit cost
              const creditCalc = calculateCredits(model, {
                promptTokens: usage.promptTokens,
                completionTokens: usage.completionTokens,
                totalTokens: usage.totalTokens,
              }, context.cloudflare.env);
              
              console.log('[CHAT] Credit calculation:', {
                providerCost: creditCalc.providerCostUSD.toFixed(6),
                creditCost: creditCalc.creditCost.toFixed(6),
              });
              
              // Deduct credits from user's balance
              const deductResult = await deductCredits({
                userId: user.id,
                amount: creditCalc.creditCost,
                type: 'deduction',
                description: `AI generation - ${model}`,
                metadata: {
                  model,
                  promptTokens: usage.promptTokens,
                  completionTokens: usage.completionTokens,
                  totalTokens: usage.totalTokens,
                  providerCostUSD: creditCalc.providerCostUSD,
                  creditCost: creditCalc.creditCost,
                  projectId,
                },
              }, context.cloudflare.env);
              
              if (deductResult.success) {
                console.log('[CHAT] ✅ Credits deducted successfully. New balance:', deductResult.newBalance?.toFixed(6));
              } else {
                console.error('[CHAT] ❌ Failed to deduct credits:', deductResult.error);
                // Note: We don't block the response if credit deduction fails
                // This prevents users from being stuck if there's a billing issue
              }
            }
          } catch (error) {
            console.error('[CHAT] Error processing credits:', error);
            // Don't block the response on credit errors
          }
        }
        
        if (finishReason !== 'length') {
          console.log('[CHAT] ✅ Stream finishing normally, reason:', finishReason);
          // Stream will close automatically when this callback finishes
        } else {
          // Handle continuation for long responses
          console.log(`[CHAT] ⚠️ Reached max token limit (${MAX_TOKENS}): Response truncated`);
          console.log('[CHAT] Note: Continuation logic removed - responses are now limited to single segment');
          // Note: Multi-segment continuation removed to fix loading state bug
          // If needed in future, implement proper stream chaining without SwitchableStream wrapper
        }
      },
    };

    // Inject web research context if available
    if (webResearchContext) {
      console.log('[CHAT] 💉 INJECTING web research context into AI prompt');
      console.log('[CHAT] 📏 Context size:', webResearchContext.length, 'characters');
      console.log('[CHAT] 📍 Injection position: Before last user message');
      
      // Add as system message before the last user message
      const lastUserIndex = messages.length - 1;
      messages.splice(lastUserIndex, 0, {
        role: 'system',
        content: webResearchContext
      });
      
      console.log('[CHAT] ✅ Context successfully injected into messages array');
      console.log('[CHAT] 📊 Total messages now:', messages.length);
    } else {
      console.log('[CHAT] ⏭️ No web research context to inject');
    }
    
    // Inject Unsplash image context if available
    if (imageContext) {
      console.log('[CHAT] 🖼️ INJECTING Unsplash image context');
      const lastUserIndex = messages.length - 1;
      messages.splice(lastUserIndex, 0, {
        role: 'system',
        content: imageContext
      });
      console.log('[CHAT] ✅ Unsplash images injected');
    }
    
    // Inject project type context if available
    if (projectType) {
      console.log('[CHAT] 🏷️ INJECTING project type context:', projectType);
      
      let projectTypeContext = '';
      
      if (projectType === 'ecommerce') {
        projectTypeContext = `

PROJECT CONTEXT: This is an ECOMMERCE project.

Focus your assistance on:
- Product catalogs and listings
- Shopping cart functionality
- Checkout flows and payment integration
- Inventory management
- Order processing
- Customer accounts and authentication
- Product search and filtering
- Payment gateway integration (Stripe, PayPal, etc.)
- Shipping and tax calculations

Prioritize ecommerce best practices and patterns in your responses.
`;
      } else if (projectType === 'custom') {
        projectTypeContext = `

PROJECT CONTEXT: This is a CUSTOM WEBSITE project.

Focus your assistance on:
- Flexible layouts and responsive design
- Custom functionality and features
- General web development best practices
- Component architecture
- State management
- API integration
- Performance optimization
- Accessibility

Prioritize flexibility and customization in your responses.
`;
      }
      
      if (projectTypeContext) {
        const lastUserIndex = messages.length - 1;
        messages.splice(lastUserIndex, 0, {
          role: 'system',
          content: projectTypeContext
        });
        console.log('[CHAT] ✅ Project type context injected');
      }
    }

    // Validate all messages before sending to AI
    // Also truncate oversized assistant messages to prevent context window overflow.
    // Large ecommerce customizations can produce 30k+ token responses; sending them
    // back verbatim on the next turn causes the model to produce nothing.
    const MAX_ASSISTANT_MSG_CHARS = 12000; // ~3k tokens — enough for context, not enough to overflow
    const validatedMessages = messages.map((msg: any) => {
      // Truncate large assistant messages (keep tail — most recent code is most relevant)
      if (msg.role === 'assistant' && typeof msg.content === 'string' && msg.content.length > MAX_ASSISTANT_MSG_CHARS) {
        const truncated = msg.content.slice(-MAX_ASSISTANT_MSG_CHARS);
        return { ...msg, content: `[...truncated for context...]\n${truncated}` };
      }

      if (Array.isArray(msg.content)) {
        // Filter out undefined or invalid content items
        const validContent = msg.content.filter((item: any) => {
          if (!item || !item.type) return false;
          if (item.type === 'text' && item.text === undefined) return false;
          if (item.type === 'image_url' && !item.image_url) return false;
          return true;
        });
        
        // If all items were filtered out, convert to simple text message
        if (validContent.length === 0) {
          return {
            ...msg,
            content: 'Invalid message content'
          };
        }
        
        return {
          ...msg,
          content: validContent
        };
      }
      return msg;
    });

    let result = await streamText(validatedMessages, context.cloudflare.env, options, projectId, projectType || undefined, enableCloudTools, resolvedSkillsContext, request);

    // For simple responses (no continuation needed), return the AI SDK stream directly
    // This ensures proper stream closure detection by the client
    return result.toDataStreamResponse({
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        ...(projectId && { 'X-Project-ID': projectId }),
      },
    });
  } catch (error: any) {
    console.log('[CHAT-ERROR] Error caught in route handler:', error);
    
    // Check if this is a rate limit error that should trigger rotation
    const isRateLimit = error?.statusCode === 402 || 
                       error?.status === 402 ||
                       (error?.message && error.message.includes('insufficient credits'));
    
    if (isRateLimit) {
      console.log('[CHAT-ERROR] 🚨 Rate limit error detected in route handler');
      console.log('[CHAT-ERROR] This should have been handled by streamText rotation');
      console.log('[CHAT-ERROR] Rethrowing to trigger retry...');
    }
    
    console.log(error);

    throw new Response(null, {
      status: 500,
      statusText: 'Internal Server Error',
    });
  }
}


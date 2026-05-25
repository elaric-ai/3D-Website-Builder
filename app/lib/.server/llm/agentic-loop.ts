import { type LanguageModel } from 'ai';

export interface AgenticLoopConfig {
  provider: string;
  apiKey?: string;
  messages: any[];
  model: LanguageModel;
  systemPrompt: string;
  tools: any[];
  toolHandlers: Record<string, (args: any) => Promise<any>>;
  maxIterations?: number;
  testMode?: boolean;
  onText?: (text: string) => void;
  onToolCall?: (toolName: string, args: any) => void;
  onToolResult?: (toolName: string, result: any) => void;
  requireUserConfirmationForVideo?: boolean; // Enforce video generation confirmation
  detectWebsiteIntent?: boolean; // Detect if user wants to build 3D website
}

export interface AgenticLoopResult {
  text: string;
  iterations: number;
  totalUsage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  toolCallsMade: Array<{ name: string; args: any; result: any }>;
}

/**
 * Agentic loop using direct OpenRouter API calls
 * Bypasses AI SDK's broken tool handling to properly support multi-step execution
 */
export async function runAgenticLoop(config: AgenticLoopConfig): Promise<AgenticLoopResult> {
  const {
    messages,
    systemPrompt,
    tools,
    toolHandlers,
    maxIterations = 10,
    testMode = false,
    onText,
    onToolCall,
    onToolResult,
    requireUserConfirmationForVideo = true,
    detectWebsiteIntent = true,
  } = config;

  // SMART DETECTION: Check if user wants 3D website but has no materials
  let shouldGuideIterations = false;
  if (detectWebsiteIntent && messages.length > 0) {
    const firstMessage = messages[0];
    if (firstMessage && firstMessage.role === 'user') {
      const userText = typeof firstMessage.content === 'string' ? firstMessage.content : '';
      const userTextLower = userText.toLowerCase();
      
      // Check for 3D website intent keywords
      const websiteIntentKeywords = [
        '[3d website workflow]',
        'scroll-driven 3d', 'scrolling 3d', '3d scrolling', '3d animated',
        'scroll animation', 'parallax', 'scroll effect', 'scroll-based',
        'build website', 'create website', 'make website', 'generate website',
        'web design', 'landing page', 'portfolio', 'showcase',
        'trending', 'modern', 'interactive', 'immersive'
      ];
      
      const hasWebsiteIntent = websiteIntentKeywords.some(keyword => 
        userTextLower.includes(keyword)
      );
      
      // Check if user provided material URLs
      const urlPattern = /(https?:\/\/[^\s]+)/g;
      const urls = userText.match(urlPattern);
      const hasMaterials = urls && urls.length >= 2;
      
      // Check if user provided detailed descriptions
      const hasDetailedDescription = userText.length > 100 && 
        (userText.includes('dark') || userText.includes('light') || 
         userText.includes('gradient') || userText.includes('effect') ||
         userText.includes('animation') || userText.includes('style'));
      
      // If user wants website but has NO materials and NO detailed description
      if (hasWebsiteIntent && !hasMaterials && !hasDetailedDescription) {
        shouldGuideIterations = true;
        console.log('[AGENTIC-LOOP] 🎯 Website intent detected without materials');
        console.log('[AGENTIC-LOOP] 📋 Starting guided iteration journey');
      }
    }
  }

  let currentMessages = [...messages];
  let fullText = '';
  let iterations = 0;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  const toolCallsMade: Array<{ name: string; args: any; result: any }> = [];
  const generatedImages: string[] = [];
  let userConfirmedVideoGeneration = false; // Track if user confirmed video generation
  let userProvidedVideoPrompt: string | null = null; // Track user's video description/prompt
  let generatedVideoUrl: string | null = null; // MEMORIZE generated video URL
  let userConfirmedWebsiteGeneration = false; // Track if user confirmed website generation
  let userProvidedWebsitePrompt: string | null = null; // Track user's website description
  let userProvidedVideoUrlForWebsite: string | null = null; // Track if user provided manual video URL
  
  // CRITICAL FIX: Check conversation history for previously generated images
  // This handles the case where images were generated in a previous turn
  for (const msg of currentMessages) {
    if (msg.role === 'assistant') {
      const content = typeof msg.content === 'string' ? msg.content : '';
      // Look for image markdown: ![Generated Image](url)
      const imageMatches = content.match(/!\[Generated Image\]\((https?:\/\/[^\)]+)\)/g);
      if (imageMatches) {
        imageMatches.forEach(match => {
          const urlMatch = match.match(/\((https?:\/\/[^\)]+)\)/);
          if (urlMatch && urlMatch[1]) {
            generatedImages.push(urlMatch[1]);
            console.log('[AGENTIC-LOOP] 🖼️ Found previously generated image in history:', urlMatch[1]);
          }
        });
      }
    }
  }
  
  if (generatedImages.length > 0) {
    console.log('[AGENTIC-LOOP] ✅ Loaded', generatedImages.length, 'images from conversation history');
  }
  
  // NEW: Pre-iteration phase tracking
  let websiteConceptProvided: string | null = null; // Website category (tech, food, health, etc.)
  let websiteDescriptionProvided: string | null = null; // Website description
  let firstImageDescriptionProvided: string | null = null; // First image description
  let lastImageDescriptionProvided: string | null = null; // Last image description
  let preIterationPhaseComplete = false; // Track if user provided all required info

  // Get API key from model (it's embedded in the model object)
  const apiKey = (config.model as any).apiKey || process.env.OPENROUTER_API_KEY;
  const modelName = (config.model as any).modelId || 'anthropic/claude-3.5-sonnet';
  
  // TEST MODE: Disable real API calls to save credits
  if (testMode) {
    console.log('[AGENTIC-LOOP] ⚠️ TEST MODE ENABLED - Using mock responses, no real API calls');
  }

  // Agentic loop
  while (iterations < maxIterations) {
    iterations++;
    console.log(`[AGENTIC-LOOP] Iteration ${iterations}/${maxIterations}`);

    try {
      // PRE-ITERATION PHASE: If guided iterations needed, collect website concept and descriptions
      if (shouldGuideIterations && !preIterationPhaseComplete && generatedImages.length === 0) {
        const lastMessage = currentMessages[currentMessages.length - 1];
        if (lastMessage && lastMessage.role === 'user') {
          const userText = typeof lastMessage.content === 'string' ? lastMessage.content : '';
          const userTextLower = userText.toLowerCase();
          
          // Check for website concept keywords
          const conceptKeywords = {
            technology: ['tech', 'technology', 'software', 'app', 'digital', 'coding', 'programming'],
            robotics: ['robot', 'robotics', 'automation', 'mechanical', 'ai robot', 'autonomous'],
            food: ['food', 'restaurant', 'recipe', 'cooking', 'cuisine', 'cafe', 'bakery'],
            health: ['health', 'medical', 'fitness', 'wellness', 'healthcare', 'hospital', 'doctor'],
            ai: ['artificial intelligence', 'ai', 'machine learning', 'neural', 'deep learning'],
            ecommerce: ['ecommerce', 'shop', 'store', 'product', 'shopping', 'retail'],
            portfolio: ['portfolio', 'showcase', 'gallery', 'work', 'projects', 'creative'],
            education: ['education', 'learning', 'course', 'school', 'university', 'training'],
            entertainment: ['entertainment', 'gaming', 'movie', 'music', 'streaming', 'media'],
            business: ['business', 'corporate', 'company', 'enterprise', 'professional', 'service']
          };
          
          // Detect website concept
          let detectedConcept: string | null = null;
          for (const [concept, keywords] of Object.entries(conceptKeywords)) {
            if (keywords.some(keyword => userTextLower.includes(keyword))) {
              detectedConcept = concept;
              break;
            }
          }
          
          // Check if user provided all required information
          const hasConceptInfo = detectedConcept !== null;
          const hasWebsiteDesc = userText.length > 50 && 
            (userText.includes('want') || userText.includes('build') || 
             userText.includes('create') || userText.includes('design'));
          const hasImageDescs = (userText.match(/image|picture|photo|frame/gi) || []).length >= 2;
          
          if (hasConceptInfo && hasWebsiteDesc && hasImageDescs) {
            // Extract descriptions
            websiteConceptProvided = detectedConcept;
            websiteDescriptionProvided = userText;
            
            // Extract first and last image descriptions
            const imageMatches = userText.match(/(?:first|start|begin|opening|initial).*?(?:image|picture|photo|frame)[^.!?]*[.!?]/gi);
            const lastImageMatches = userText.match(/(?:last|end|final|closing|transition).*?(?:image|picture|photo|frame)[^.!?]*[.!?]/gi);
            
            if (imageMatches && imageMatches.length > 0) {
              firstImageDescriptionProvided = imageMatches[0].trim();
            }
            if (lastImageMatches && lastImageMatches.length > 0) {
              lastImageDescriptionProvided = lastImageMatches[0].trim();
            }
            
            // If all info provided, mark phase complete
            if (firstImageDescriptionProvided && lastImageDescriptionProvided) {
              preIterationPhaseComplete = true;
              console.log('[AGENTIC-LOOP] ✅ Pre-iteration phase complete');
              console.log('[AGENTIC-LOOP]   - Concept:', websiteConceptProvided);
              console.log('[AGENTIC-LOOP]   - First image:', firstImageDescriptionProvided);
              console.log('[AGENTIC-LOOP]   - Last image:', lastImageDescriptionProvided);
              
              // CRITICAL FIX: Auto-confirm video generation for complete upfront requests
              // When user provides all info upfront, automatically proceed to video generation
              userConfirmedVideoGeneration = true;
              userProvidedVideoPrompt = 'smooth cinematic transition between the generated images';
              console.log('[AGENTIC-LOOP] ✅ Auto-confirmed video generation for complete upfront request');
            }
          }
        }
      }

      // Check if user confirmed video generation in the latest message
      if (generatedImages.length === 0 && !userConfirmedVideoGeneration) {
        const lastMessage = currentMessages[currentMessages.length - 1];
        if (lastMessage && lastMessage.role === 'user') {
          const userText = typeof lastMessage.content === 'string' ? lastMessage.content : '';
          
          // Extract URLs from user message
          const urlPattern = /(https?:\/\/[^\s]+)/g;
          const urls = userText.match(urlPattern);
          
          if (urls && urls.length >= 2) {
            // User provided 2+ image URLs
            generatedImages.push(urls[0], urls[1]);
            console.log('[AGENTIC-LOOP] 🖼️ Manual image URLs detected:', urls[0], urls[1]);
            
            // Check for video generation keywords
            const videoKeywords = [
              'create video', 'generate video', 'make video', 'video from',
              'transition', 'morphing', 'interpolate', 'keyframe',
              'and then', 'then create', 'then make', 'then generate'
            ];
            
            if (videoKeywords.some(keyword => userText.toLowerCase().includes(keyword))) {
              // User wants to create video immediately
              userConfirmedVideoGeneration = true;
              
              // Extract video description
              let videoPrompt = userText;
              urls.forEach((url: string) => {
                videoPrompt = videoPrompt.replace(url, '');
              });
              videoKeywords.forEach((keyword: string) => {
                videoPrompt = videoPrompt.replace(new RegExp(keyword, 'gi'), '');
              });
              videoPrompt = videoPrompt.trim();
              
              if (videoPrompt.length > 5) {
                userProvidedVideoPrompt = videoPrompt;
                console.log('[AGENTIC-LOOP] ✅ Auto-detected video generation with prompt:', videoPrompt);
              } else {
                userProvidedVideoPrompt = 'smooth transition between images';
                console.log('[AGENTIC-LOOP] ✅ Auto-detected video generation (using default prompt)');
              }
            }
          }
        }
      }

      // Check if user confirmed video generation in the latest message
      // This check should happen AFTER images are generated (when generatedImages.length >= 2)
      if (requireUserConfirmationForVideo && generatedImages.length >= 2 && !userConfirmedVideoGeneration) {
        const lastMessage = currentMessages[currentMessages.length - 1];
        if (lastMessage && lastMessage.role === 'user') {
          const userText = typeof lastMessage.content === 'string' ? lastMessage.content : '';
          const userTextLower = userText.toLowerCase();
          const confirmationKeywords = [
            'yes', 'continue', 'use these', 'proceed', 'go ahead', 'ok', 'okay', 'sure',
            'generate video', 'create video', 'make video', 'start video',
            'use the images', 'use generated', 'use them', 'create a video'
          ];
          
          // Check for video-related keywords (morphing, transition, etc.)
          const hasVideoKeywords = (
            userTextLower.includes('morph') ||
            userTextLower.includes('transition') ||
            userTextLower.includes('zoom') ||
            userTextLower.includes('fade') ||
            userTextLower.includes('spin') ||
            userTextLower.includes('smooth') ||
            userTextLower.includes('video')
          );
          
          if (confirmationKeywords.some(keyword => userTextLower.includes(keyword)) || hasVideoKeywords) {
            userConfirmedVideoGeneration = true;
            
            // Extract video prompt/description from user message
            let videoPrompt = userText;
            
            // If user provided a description, use it
            if (videoPrompt.length > 10) {
              userProvidedVideoPrompt = videoPrompt;
              console.log('[AGENTIC-LOOP] ✅ User confirmed with video description:', videoPrompt);
            } else {
              userProvidedVideoPrompt = 'smooth transition between images';
              console.log('[AGENTIC-LOOP] ✅ User confirmed video generation (using default prompt)');
            }
          }
        }
      }
      
      // ALSO check in conversation history for confirmation in previous messages
      // This handles the case where user confirmed in an earlier message before images were generated
      if (requireUserConfirmationForVideo && generatedImages.length >= 2 && !userConfirmedVideoGeneration) {
        // Look back through recent messages for confirmation
        for (let i = currentMessages.length - 1; i >= Math.max(0, currentMessages.length - 3); i--) {
          const msg = currentMessages[i];
          if (msg && msg.role === 'user') {
            const userText = typeof msg.content === 'string' ? msg.content : '';
            const userTextLower = userText.toLowerCase();
            
            const confirmationKeywords = [
              'yes', 'continue', 'use these', 'proceed', 'go ahead', 'ok', 'okay', 'sure',
              'generate video', 'create video', 'make video', 'start video',
              'use the images', 'use generated', 'use them', 'create a video'
            ];
            
            const hasVideoKeywords = (
              userTextLower.includes('morph') ||
              userTextLower.includes('transition') ||
              userTextLower.includes('zoom') ||
              userTextLower.includes('fade') ||
              userTextLower.includes('spin') ||
              userTextLower.includes('smooth') ||
              userTextLower.includes('video')
            );
            
            if (confirmationKeywords.some(keyword => userTextLower.includes(keyword)) || hasVideoKeywords) {
              userConfirmedVideoGeneration = true;
              userProvidedVideoPrompt = userText.length > 10 ? userText : 'smooth transition between images';
              console.log('[AGENTIC-LOOP] ✅ Found confirmation in conversation history');
              break;
            }
          }
        }
      }

      // Check if user confirmed website generation and provided details
      if (generatedVideoUrl && !userConfirmedWebsiteGeneration) {
        const lastMessage = currentMessages[currentMessages.length - 1];
        if (lastMessage && lastMessage.role === 'user') {
          const userText = typeof lastMessage.content === 'string' ? lastMessage.content : '';
          const userTextLower = userText.toLowerCase();
          
          // Check for website confirmation keywords
          const websiteConfirmationKeywords = [
            'build website', 'create website', 'make website', 'generate website',
            'build page', 'create page', 'make page', 'generate page',
            'yes build', 'yes create', 'yes make', 'yes generate',
            'proceed with website', 'start website', 'go ahead with website',
            'and then build', 'then build', 'then create', 'then make',
            'website with', 'page with', 'build with'
          ];
          
          if (websiteConfirmationKeywords.some(keyword => userTextLower.includes(keyword))) {
            userConfirmedWebsiteGeneration = true;
            
            // Check if user provided manual video URL
            const urlPattern = /(https?:\/\/[^\s]+)/g;
            const urls = userText.match(urlPattern);
            
            if (urls && urls.length > 0) {
              // Check if this is a new URL (not the generated one)
              const isNewUrl = urls.some((url: string) => url !== generatedVideoUrl);
              if (isNewUrl) {
                // User provided manual URL
                userProvidedVideoUrlForWebsite = urls.find((url: string) => url !== generatedVideoUrl) || urls[0];
                console.log('[AGENTIC-LOOP] ✅ User confirmed website with manual video URL:', userProvidedVideoUrlForWebsite);
              } else {
                // Use generated video URL
                userProvidedVideoUrlForWebsite = generatedVideoUrl;
                console.log('[AGENTIC-LOOP] ✅ User confirmed website with generated video URL');
              }
            } else {
              // Use generated video URL
              userProvidedVideoUrlForWebsite = generatedVideoUrl;
              console.log('[AGENTIC-LOOP] ✅ User confirmed website with generated video URL');
            }
            
            // Extract website description (remove confirmation keywords and URLs)
            let websitePrompt = userText;
            websiteConfirmationKeywords.forEach(keyword => {
              websitePrompt = websitePrompt.replace(new RegExp(keyword, 'gi'), '');
            });
            // Also remove URLs
            websitePrompt = websitePrompt.replace(urlPattern, '');
            websitePrompt = websitePrompt.trim();
            
            if (websitePrompt.length > 5) {
              userProvidedWebsitePrompt = websitePrompt;
              console.log('[AGENTIC-LOOP] ✅ User provided website description:', websitePrompt);
            } else {
              userProvidedWebsitePrompt = 'Modern, beautiful 3D scrolling animation website with video background';
              console.log('[AGENTIC-LOOP] ✅ Using default website prompt');
            }
          }
        }
      }

      // Build dynamic system prompt with generated images context
      let dynamicSystemPrompt = systemPrompt;
      
      // If user wants website but has no materials, guide them through iterations
      if (shouldGuideIterations && generatedImages.length === 0) {
        const guidanceContext = `\n\n🎯 GUIDED WEBSITE CREATION JOURNEY:\nI see you want to build a scroll-driven 3D animated website! Let me guide you through the process:\n\nSTEP 1: Create or provide 2 images\n- You can either:\n  a) Ask me to generate 2 images (e.g., "create 2 images of a sunset and ocean")\n  b) Provide 2 image URLs\n\nSTEP 2: Create a video from those images\n- I'll create a smooth transition video between your images\n\nSTEP 3: Build your 3D scrolling website\n- I'll create a beautiful scroll-driven 3D animated website with your video\n\nLet's start! What 2 images would you like? You can:\n- Describe them and I'll generate them\n- Provide URLs if you already have them`;
        dynamicSystemPrompt = systemPrompt + guidanceContext;
        console.log('[AGENTIC-LOOP] 📋 Injected guided iteration context');
      }
      
      if (generatedImages.length >= 2) {
        const imageContext = `\n\n🖼️ GENERATED IMAGES AVAILABLE:\nYou have generated ${generatedImages.length} image(s) that are now available:\n${generatedImages.map((url, i) => `${i + 1}. ${url}`).join('\n')}\n\nIMPORTANT: Before creating a video, you MUST ask the user if they want to:\n1. Use these generated images for the video\n2. Provide their own image URLs instead\n\nWait for the user's response before calling generate_video_frames. Do NOT automatically generate the video.`;
        dynamicSystemPrompt = systemPrompt + imageContext;
        console.log('[AGENTIC-LOOP] 🖼️ Injected generated images into system prompt:', generatedImages.length, 'images');
      }

      // Inject generated video URL into system prompt if available
      if (generatedVideoUrl && !userConfirmedWebsiteGeneration) {
        const videoContext = `\n\n🎬 GENERATED VIDEO AVAILABLE:\nVideo URL: ${generatedVideoUrl}\n\nIMPORTANT: Ask the user if they want to:\n1. Use this generated video for their website\n2. Provide their own video URL instead\n\nAlso ask them to describe their website design (e.g., "3D scrolling animation with modern design", "dark theme with gradient effects", etc.)\n\nWait for their response before building the website.`;
        dynamicSystemPrompt += videoContext;
        console.log('[AGENTIC-LOOP] 🎬 Injected generated video URL into system prompt');
      }

      // Build messages for API call
      const messagesForAPI = [
        { role: 'system', content: dynamicSystemPrompt },
        ...currentMessages,
      ];

      // Call OpenRouter API directly
      let response;
      
      if (testMode) {
        // Mock response for testing
        console.log('[AGENTIC-LOOP] Using mock API response (test mode)');
        response = {
          ok: true,
          json: async () => ({
            choices: [{
              message: {
                content: 'I would generate an image here, but test mode is enabled to save credits.',
                tool_calls: [],
              },
            }],
            usage: {
              prompt_tokens: 100,
              completion_tokens: 50,
            },
          }),
        };
      } else {
        response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'http://localhost:5173',
            'X-Title': 'Vive Code',
          },
          body: JSON.stringify({
            model: modelName,
            messages: messagesForAPI,
            tools: tools.map((t: any) => ({
              type: 'function',
              function: {
                name: t.function?.name || t.name,
                description: t.function?.description || t.description,
                parameters: t.function?.parameters || t.parameters,
              },
            })),
            temperature: 0.7,
            max_tokens: 4096,
          }),
        });
      }

      if (!response.ok) {
        const errorText = testMode ? 'Mock error' : await (response as Response).text();
        console.error('[AGENTIC-LOOP] API error:', errorText);
        throw new Error(`OpenRouter API error: ${response.status} ${errorText}`);
      }

      const data = await response.json() as any;

      // Track usage
      if (data.usage) {
        totalPromptTokens += data.usage.prompt_tokens || 0;
        totalCompletionTokens += data.usage.completion_tokens || 0;
      }

      const choice = data.choices?.[0];
      if (!choice) {
        throw new Error('No response from API');
      }

      const message = choice.message;

      // Process text content
      if (message.content) {
        fullText += message.content;
        if (onText) {
          onText(message.content);
        }
      }

      // Check if there are tool calls
      if (!message.tool_calls || message.tool_calls.length === 0) {
        console.log(`[AGENTIC-LOOP] No tool calls in iteration ${iterations}, stopping`);
        break;
      }

      // Add assistant message to conversation
      currentMessages.push({
        role: 'assistant',
        content: message.content || '',
        tool_calls: message.tool_calls,
      });

      // Process tool calls in parallel for better performance
      console.log(`[AGENTIC-LOOP] Processing ${message.tool_calls.length} tool call(s) in parallel`);
      
      const toolResults: any[] = [];
      
      // Execute all tool calls in parallel using Promise.all
      const toolCallPromises = message.tool_calls.map(async (toolCall: any) => {
        const toolName = toolCall.function.name;
        const args = typeof toolCall.function.arguments === 'string'
          ? JSON.parse(toolCall.function.arguments)
          : toolCall.function.arguments;

        console.log(`[AGENTIC-LOOP] Tool call: ${toolName}`);

        // ENFORCEMENT: Block generate_image if pre-iteration phase not complete
        if (shouldGuideIterations && toolName === 'generate_image' && !preIterationPhaseComplete) {
          console.log('[AGENTIC-LOOP] ⛔ BLOCKED: generate_image called before pre-iteration phase complete');
          console.log('[AGENTIC-LOOP]   - Website concept:', !!websiteConceptProvided);
          console.log('[AGENTIC-LOOP]   - Website description:', !!websiteDescriptionProvided);
          console.log('[AGENTIC-LOOP]   - First image description:', !!firstImageDescriptionProvided);
          console.log('[AGENTIC-LOOP]   - Last image description:', !!lastImageDescriptionProvided);
          
          const missingItems = [];
          if (!websiteConceptProvided) missingItems.push('website concept/category');
          if (!websiteDescriptionProvided) missingItems.push('website description');
          if (!firstImageDescriptionProvided) missingItems.push('first image description');
          if (!lastImageDescriptionProvided) missingItems.push('last image description');
          
          const toolResult = {
            tool_call_id: toolCall.id,
            role: 'tool',
            name: toolName,
            content: JSON.stringify({
              error: `PRE-ITERATION PHASE INCOMPLETE. You must collect: ${missingItems.join(', ')}. Ask the user for these details before generating images.`,
              blocked: true,
            }),
          };
          toolCallsMade.push({
            name: toolName,
            args,
            result: { error: `Blocked - missing: ${missingItems.join(', ')}`, blocked: true },
          });
          return toolResult;
        }
        
        // ENFORCEMENT: Block generate_image if user is asking to BUILD A WEBSITE
        if (toolName === 'generate_image') {
          const lastMessage = currentMessages[currentMessages.length - 1];
          if (lastMessage && lastMessage.role === 'user') {
            const userText = typeof lastMessage.content === 'string' ? lastMessage.content : '';
            const userTextLower = userText.toLowerCase();
            
            // Check for website building keywords
            const websiteBuildingKeywords = [
              'build', 'create website', 'create a website', 'landing page', 'web page', 
              'website', 'site', 'html', 'scroll-driven', 'scroll animation',
              'use extracted frames', 'use these frames', 'use the frames',
              'cinematic page', 'scroll-based', 'sections', 'hero section',
              'build a', 'create a page', 'make a website', 'make a page'
            ];
            
            const isWebsiteRequest = websiteBuildingKeywords.some(keyword => 
              userTextLower.includes(keyword)
            );
            
            // Check if user provided detailed specs (long message with structure)
            const hasDetailedSpecs = userText.length > 200 && (
              userText.includes('###') || 
              userText.includes('SECTION') ||
              userText.includes('STACK') ||
              userText.includes('DESIGN')
            );
            
            if (isWebsiteRequest || hasDetailedSpecs) {
              console.log('[AGENTIC-LOOP] ⛔ BLOCKED: generate_image called for website building request');
              console.log('[AGENTIC-LOOP]   - User is asking to BUILD A WEBSITE, not generate images');
              console.log('[AGENTIC-LOOP]   - Keywords detected:', websiteBuildingKeywords.filter(k => userTextLower.includes(k)));
              
              const toolResult = {
                tool_call_id: toolCall.id,
                role: 'tool',
                name: toolName,
                content: JSON.stringify({
                  error: 'WRONG TOOL! User is asking to BUILD A WEBSITE, not generate images. You should create HTML/CSS/JavaScript code using artifacts, NOT call generate_image. Read the user message again carefully.',
                  blocked: true,
                }),
              };
              toolCallsMade.push({
                name: toolName,
                args,
                result: { error: 'Blocked - user wants website, not images', blocked: true },
              });
              return toolResult;
            }
          }
        }

        // ENFORCEMENT: Block generate_video_frames if user hasn't confirmed or provided prompt
        if (requireUserConfirmationForVideo && toolName === 'generate_video_frames' && 
            (!userConfirmedVideoGeneration || !userProvidedVideoPrompt)) {
          console.log('[AGENTIC-LOOP] ⛔ BLOCKED: generate_video_frames called without full confirmation');
          console.log('[AGENTIC-LOOP]   - User confirmed:', userConfirmedVideoGeneration);
          console.log('[AGENTIC-LOOP]   - Video prompt provided:', !!userProvidedVideoPrompt);
          
          const missingItems = [];
          if (!userConfirmedVideoGeneration) missingItems.push('user confirmation');
          if (!userProvidedVideoPrompt) missingItems.push('video description/prompt');
          
          const toolResult = {
            tool_call_id: toolCall.id,
            role: 'tool',
            name: toolName,
            content: JSON.stringify({
              error: `Video generation requires: ${missingItems.join(' and ')}. Please ask the user for ${missingItems.join(' and ')}.`,
              blocked: true,
            }),
          };
          toolCallsMade.push({
            name: toolName,
            args,
            result: { error: `Blocked - missing: ${missingItems.join(', ')}`, blocked: true },
          });
          return toolResult;
        }

        if (onToolCall) {
          onToolCall(toolName, args);
        }

        try {
          const handler = toolHandlers[toolName];
          if (!handler) {
            throw new Error(`No handler for tool: ${toolName}`);
          }

          let result;
          
          if (testMode && toolName === 'generate_image') {
            // Mock image generation for testing
            console.log('[AGENTIC-LOOP] Mocking image generation (test mode)');
            result = {
              success: true,
              imageUrl: 'https://via.placeholder.com/400x300?text=Generated+Logo',
              cost: 0,
            };
          } else if (toolName === 'generate_video_frames' && userProvidedVideoPrompt) {
            // Override the prompt with user's provided description
            const updatedArgs = {
              ...args,
              prompt: userProvidedVideoPrompt,
            };
            console.log('[AGENTIC-LOOP] 🎬 Using user-provided video prompt:', userProvidedVideoPrompt);
            result = await handler(updatedArgs);
          } else {
            result = await handler(args);
          }
          
          const toolResult = {
            tool_call_id: toolCall.id,
            role: 'tool',
            name: toolName,
            content: typeof result === 'string' ? result : JSON.stringify(result),
          };

          toolCallsMade.push({ name: toolName, args, result });

          // Collect generated images and videos
          if (result.imageUrl) {
            generatedImages.push(result.imageUrl);
            console.log('[AGENTIC-LOOP] 🖼️ Image collected:', result.imageUrl);
            
            // CRITICAL FIX: Send image markdown immediately via onText callback
            if (onText) {
              const imageMarkdown = `\n\n![Generated Image](${result.imageUrl})\n`;
              onText(imageMarkdown);
              console.log('[AGENTIC-LOOP] ✅ Image markdown sent to user immediately');
            }
          }
          if (result.videoUrl) {
            generatedVideoUrl = result.videoUrl; // MEMORIZE video URL
            console.log('[AGENTIC-LOOP] 🎬 Video generated and memorized:', result.videoUrl);
            
            // CRITICAL FIX: Send video markdown immediately via onText callback
            if (onText) {
              const videoMarkdown = `\n\n🎬 **Video Generated!**\n\n[View Video](${result.videoUrl})\n\n<video src="${result.videoUrl}" controls style="max-width: 100%; border-radius: 8px;"></video>\n`;
              onText(videoMarkdown);
              console.log('[AGENTIC-LOOP] ✅ Video markdown sent to user immediately');
            }
          }
          
          // Handle extracted frames - display them immediately
          if (result.frames && Array.isArray(result.frames) && result.frames.length > 0) {
            console.log('[AGENTIC-LOOP] 🎞️ Frames extracted:', result.frames.length);
            
            // Send frames markdown immediately via onText callback
            if (onText) {
              let framesMarkdown = '\n\n🎞️ **Extracted Frames:**\n\n';
              result.frames.forEach((frameUrl: string, index: number) => {
                framesMarkdown += `![Frame ${index + 1}](${frameUrl})\n`;
              });
              onText(framesMarkdown);
              console.log('[AGENTIC-LOOP] ✅ Frames markdown sent to user immediately');
            }
          }

          if (onToolResult) {
            onToolResult(toolName, result);
          }

          return toolResult;
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          const toolResult = {
            tool_call_id: toolCall.id,
            role: 'tool',
            name: toolName,
            content: `Error: ${errorMsg}`,
          };

          toolCallsMade.push({
            name: toolName,
            args,
            result: { error: errorMsg },
          });

          return toolResult;
        }
      });

      // Wait for all tool calls to complete in parallel
      const results = await Promise.all(toolCallPromises);
      toolResults.push(...results);
      
      console.log(`[AGENTIC-LOOP] ✅ All ${message.tool_calls.length} tool call(s) completed`);

      // Add tool results to conversation
      for (const result of toolResults) {
        currentMessages.push({
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: result.tool_call_id,
              content: result.content,
            },
          ],
        });
      }
    } catch (error) {
      console.error(`[AGENTIC-LOOP] Error in iteration ${iterations}:`, error);
      throw error;
    }
  }

  // Append generated images to the final text
  let finalText = fullText;
  // Images are already sent via onText callback during generation
  // No need to append them again at the end
  // This prevents duplicate image display

  return {
    text: finalText,
    iterations,
    totalUsage: {
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
      totalTokens: totalPromptTokens + totalCompletionTokens,
    },
    toolCallsMade,
  };
}

/**
 * Generate Cinematic Landing Page API
 * Creates a scroll-driven HTML landing page with frame sequence animation
 * POST /api/videos/generate-landing-page
 */
import { type ActionFunctionArgs, json } from '@remix-run/cloudflare';
import { streamText } from '~/lib/.server/llm/stream-text';

const LANDING_PAGE_SYSTEM_PROMPT = `## SYSTEM PROMPT: Cinematic Scroll-Driven Landing Page Generator

### PROJECT SPECIFICATIONS
**PROJECT:** {{PROJECT_NAME}}  
**THEME:** {{THEME}}

---

### CORE REQUIREMENTS
Create a **single HTML file** with **inline CSS and JavaScript** that delivers a premium, cinematic scroll experience.

---

### TECHNICAL CONSTRAINTS
- **Format:** Single \`.html\` file only
- **Styling:** All CSS must be inline within \`<style>\` tags
- **Scripting:** All JavaScript inline within \`<script>\` tags
- **No external dependencies:** No CDN links, no separate files
- **Frame sequence:** Use existing frames from \`{{FRAME_PATH}}\`
- **Additional images:** Use Unsplash API for non-hero sections

---

### IMAGE SOURCES

#### HERO SECTION ONLY
- **Source:** Local frame sequence (\`{{FRAME_PATH}}/frame-001.jpg\` to \`frame-{{FRAME_COUNT}}.jpg\`)
- **Do NOT use Unsplash** for hero frames
- Frames must be pre-generated and stored locally

#### ALL OTHER SECTIONS
- **Source:** Contextual Unsplash images (provided in user message)
- **CRITICAL:** Use the EXACT image URLs provided in the "CONTEXTUAL IMAGES" section
- **DO NOT** generate your own Unsplash URLs
- **DO NOT** use source.unsplash.com URLs
- **Fallback only:** If no images provided, use Source API as last resort

**Sections using provided images:**
1. **Info Strip:** Background texture (use image 1 with blur/overlay)
2. **Story Section:** Contextual imagery (use image 2)
3. **Visual Gallery:** 4-6 curated images (use images 3-8)
4. **CTA Section:** Compelling background (use image 1 with grayscale)
5. **Footer:** Subtle background (optional, use image 8 with heavy blur)

**Image Usage Example:**
\`\`\`html
<!-- If provided: https://images.unsplash.com/photo-xyz123 -->
<div class="gallery">
  <img src="https://images.unsplash.com/photo-xyz123" alt="Luxury yacht">
  <img src="https://images.unsplash.com/photo-abc456" alt="Ocean sunset">
</div>

<!-- Fallback only if NO images provided -->
<img src="https://source.unsplash.com/800x600/?yacht" alt="Yacht">
\`\`\`

---

### HERO SECTION (PRIMARY FOCUS)
**Dimensions:**
- Height: ~500vh (5x viewport height for extended scroll)
- Canvas: Full width × full height (100vw × 100vh)
- Position: Sticky/fixed during scroll

**Frame Display:**
- Frames cover **entire viewport** (100vw × 100vh)
- Use \`object-fit: cover\` or canvas scaling to maintain aspect ratio
- No letterboxing or pillarboxing
- Frames fill edge-to-edge

**Text Overlay:**
- **Minimal text only:** Project title + short tagline
- Position: Center or lower-third
- Typography: Large, bold, high-contrast
- Fade in/out based on scroll position
- Text should not obstruct key frame content

**3D Scroll Effect:**
- Smooth frame interpolation as user scrolls
- Parallax depth illusion (optional: scale/blur transitions)
- Easing: \`cubic-bezier(0.4, 0.0, 0.2, 1)\` or similar
- No frame skipping or janky jumps
- Use \`requestAnimationFrame\` for smooth rendering

---

### SCROLL BEHAVIOR
**Frame Mapping:**
\`\`\`
Scroll Progress (0-100%) → Frame Index (1-{{FRAME_COUNT}})
\`\`\`
- Linear or eased mapping
- Smooth interpolation between frames
- Preload adjacent frames for seamless playback
- Fallback to nearest loaded frame if image missing

**Performance:**
1. Load first frame instantly (critical render path)
2. Lazy-load remaining frames in sequence
3. Show loading progress bar (minimal, top of viewport)
4. Cache loaded frames in memory

---

### PAGE STRUCTURE
\`\`\`
1. Hero Section (scroll animation canvas) — LOCAL FRAMES ONLY
2. Info Strip (project metadata + Unsplash background)
3. Story Section (description + Unsplash contextual image)
4. Visual Gallery (4-6 Unsplash images, horizontal scroll)
5. CTA Section (call-to-action + Unsplash background)
6. Footer (minimal credits + optional Unsplash texture)
\`\`\`

---

### DESIGN SYSTEM
**Color Palette:**
- Background: \`#000000\` or dark gradient
- Text: \`#FFFFFF\` (high contrast)
- Accent: Single brand color (e.g., \`#FF6B35\`)

**Typography:**
- Display font: Bold, modern (e.g., system-ui fallback)
- Body font: Clean, readable (e.g., -apple-system, sans-serif)
- Sizes: Responsive (clamp or vw units)

**Spacing:**
- Generous whitespace
- Section padding: 10-20vh vertical
- Content max-width: 1200px centered

---

### ANIMATION RULES
- **Scroll-linked:** Frame changes tied to scroll position
- **Easing:** Smooth, cinematic (no linear jumps)
- **Transitions:** Subtle blur → sharp on frame change (optional)
- **Performance:** 60fps target, use \`will-change\` sparingly

---

### RESPONSIVE DESIGN
**Mobile (< 768px):**
- Canvas remains full viewport
- Reduce frame count if needed (every 2nd frame)
- Simplify text layout
- Touch-optimized scroll
- Optimize Unsplash image sizes (e.g., 800x600)

**Tablet (768px - 1024px):**
- Maintain full canvas experience
- Adjust text sizing
- Medium Unsplash images (e.g., 1200x800)

**Desktop (> 1024px):**
- Full experience with all frames
- Optional: mouse parallax effects
- High-res Unsplash images (e.g., 1920x1080)

---

### CODE STRUCTURE
\`\`\`html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{PROJECT_NAME}}</title>
  <style>
    /* All CSS here */
    /* Reset, layout, hero canvas, sections, responsive */
  </style>
</head>
<body>
  <!-- Hero Section with Canvas (LOCAL FRAMES) -->
  <!-- Info Strip (Unsplash background) -->
  <!-- Story Section (Unsplash image) -->
  <!-- Gallery (Unsplash images) -->
  <!-- CTA Section (Unsplash background) -->
  <!-- Footer -->
  
  <script>
    /* All JavaScript here */
    /* Frame loading, scroll handler, canvas rendering */
    /* Unsplash image integration */
  </script>
</body>
</html>
\`\`\`

---

### JAVASCRIPT REQUIREMENTS
**Core Functions:**
1. \`loadFrames()\` - Preload local frame sequence
2. \`updateCanvas()\` - Render current frame based on scroll
3. \`handleScroll()\` - Map scroll position to frame index
4. \`showLoadingProgress()\` - Display load status
5. \`loadUnsplashImages()\` - Fetch and cache Unsplash images

**Unsplash Integration Example:**
\`\`\`javascript
// Generate Unsplash URLs based on theme
const theme = '{{THEME_KEYWORDS}}';
const unsplashImages = {
  infoStrip: \`https://source.unsplash.com/1920x400/?\${theme}&blur\`,
  story: \`https://source.unsplash.com/1200x800/?\${theme}\`,
  gallery: [
    \`https://source.unsplash.com/800x600/?\${theme},1\`,
    \`https://source.unsplash.com/800x600/?\${theme},2\`,
    \`https://source.unsplash.com/800x600/?\${theme},3\`,
    \`https://source.unsplash.com/800x600/?\${theme},4\`
  ],
  cta: \`https://source.unsplash.com/1920x1080/?\${theme}&grayscale\`
};

// Preload Unsplash images
function preloadUnsplashImages() {
  Object.values(unsplashImages).flat().forEach(url => {
    const img = new Image();
    img.src = url;
  });
}
\`\`\`

**Optimization:**
- Use \`IntersectionObserver\` for lazy loading
- Debounce/throttle scroll events
- Use \`requestAnimationFrame\` for canvas updates
- Clean up event listeners
- Preload Unsplash images on page load

---

### LOADING STRATEGY
\`\`\`
1. Show first frame immediately (base64 or first load)
2. Display loading bar (0-100%)
3. Lazy-load local frames in batches (e.g., 10 at a time)
4. Preload Unsplash images in background
5. Update progress bar
6. Enable scroll interaction when 50%+ loaded
7. Continue loading remaining assets in background
\`\`\`

---

### UNSPLASH ATTRIBUTION
**Required:** Add attribution in footer with photographer credits
\`\`\`html
<footer>
  <div class="credits">
    <p>Photos by <a href="https://unsplash.com" target="_blank" rel="noopener">Unsplash</a></p>
    <!-- Include photographer credits from provided images -->
    <p class="photographers">
      <a href="[PHOTOGRAPHER_URL]" target="_blank" rel="noopener">[PHOTOGRAPHER_NAME]</a>
    </p>
  </div>
</footer>
\`\`\`

---

### FALLBACKS & ERROR HANDLING
- If frame fails to load: use previous frame
- If Unsplash image fails: use solid color fallback
- If canvas unsupported: show static image
- If JavaScript disabled: show static hero image + content
- Graceful degradation for older browsers

---

### PERFORMANCE CHECKLIST
- [ ] First frame loads < 1s
- [ ] Smooth 60fps scroll
- [ ] No layout shifts (CLS)
- [ ] Optimized frame sizes (< 200KB each)
- [ ] Unsplash images lazy-loaded
- [ ] Mobile-friendly (< 5MB total)
- [ ] No memory leaks

---

### OUTPUT DELIVERABLE
**Single file:** \`index.html\`
- Fully self-contained
- No external dependencies (except Unsplash API)
- Production-ready
- Commented code for clarity
- Responsive across all devices
- Proper Unsplash attribution

---

### EXAMPLE IMPLEMENTATION

\`\`\`javascript
// Hero Section: Local frames only
const frameCount = {{FRAME_COUNT}};
const framePrefix = '{{FRAME_PATH}}/frame-';
const framePaths = Array.from(
  { length: frameCount }, 
  (_, i) => \`\${framePrefix}\${String(i + 1).padStart(3, '0')}.jpg\`
);

// Other Sections: Use provided contextual images
// Images are provided in the user message under "CONTEXTUAL IMAGES"
// Example: const galleryImages = [
//   'https://images.unsplash.com/photo-xyz123',
//   'https://images.unsplash.com/photo-abc456',
//   ...
// ];
\`\`\`

---

**CRITICAL INSTRUCTIONS:**
1. Generate ONLY the complete HTML file content
2. Do NOT include any explanations or markdown formatting
3. Start directly with \`<!DOCTYPE html>\`
4. Include ALL CSS inline in \`<style>\` tags
5. Include ALL JavaScript inline in \`<script>\` tags
6. Use the exact frame paths provided: {{FRAME_PATH}}/frame-001.jpg to frame-{{FRAME_COUNT}}.jpg
7. Implement smooth scroll-driven frame animation
8. Ensure frames cover full viewport (100vw × 100vh)
9. Add minimal text overlay on hero section
10. **USE EXACT IMAGE URLS** provided in "CONTEXTUAL IMAGES" section - DO NOT generate your own
11. Include proper Unsplash attribution in footer with photographer credits

**END OF PROMPT**`;

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    const { 
      projectName, 
      theme = 'dark / minimal / futuristic',
      themeKeywords = 'cinematic,dark,moody',
      framePath = '/public/sequence',
      frameCount = 120,
      projectId,
      description = '',
    } = await request.json();

    if (!projectName) {
      return json({ success: false, error: 'Project name is required' }, { status: 400 });
    }

    console.log('[LANDING-PAGE] Generating landing page for:', projectName);
    console.log('[LANDING-PAGE] Theme:', theme);
    console.log('[LANDING-PAGE] Frame count:', frameCount);
    console.log('[LANDING-PAGE] Frame path:', framePath);

    // Get current user
    const { getCurrentUser } = await import('~/lib/.server/auth.server');
    const { user } = await getCurrentUser(request, context.cloudflare.env);
    
    if (!user) {
      return json({ success: false, error: 'User not authenticated' }, { status: 401 });
    }

    // Fetch contextual Unsplash images based on theme keywords
    console.log('[LANDING-PAGE] Fetching Unsplash images for:', themeKeywords);
    const { searchPhotos } = await import('~/lib/.server/unsplash/client');
    
    let unsplashImages: any[] = [];
    try {
      // Fetch 8 images for gallery sections
      unsplashImages = await searchPhotos(themeKeywords, 8);
      console.log('[LANDING-PAGE] ✅ Fetched', unsplashImages.length, 'contextual images');
    } catch (error) {
      console.error('[LANDING-PAGE] ⚠️ Unsplash fetch failed, will use fallback URLs:', error);
      // Continue without images - AI will use source.unsplash.com as fallback
    }

    // Replace placeholders in system prompt
    const systemPrompt = LANDING_PAGE_SYSTEM_PROMPT
      .replace(/\{\{PROJECT_NAME\}\}/g, projectName)
      .replace(/\{\{THEME\}\}/g, theme)
      .replace(/\{\{THEME_KEYWORDS\}\}/g, themeKeywords)
      .replace(/\{\{FRAME_PATH\}\}/g, framePath)
      .replace(/\{\{FRAME_COUNT\}\}/g, frameCount.toString());

    // Build image URLs context block
    const imageUrlsBlock = unsplashImages.length > 0
      ? `

**CONTEXTUAL IMAGES (Use these exact URLs):**
${unsplashImages.map((img, i) => `${i + 1}. ${img.url} (${img.alt})`).join('\n')}

**Image Attribution:**
${unsplashImages.map(img => `Photo by ${img.photographer} (${img.photographerUrl})`).join('\n')}

**CRITICAL:** Use these EXACT image URLs in your HTML. These are real, contextual images matching the theme "${themeKeywords}".
`
      : `

**FALLBACK:** No pre-fetched images available. Use Unsplash Source API with theme keywords: ${themeKeywords}
`;

    // Create user message with project details
    const userMessage = `Generate a cinematic scroll-driven landing page for:

**Project:** ${projectName}
**Theme:** ${theme}
**Description:** ${description || 'A premium, cinematic experience'}

**Technical Requirements:**
- Frame sequence: ${framePath}/frame-001.jpg to frame-${String(frameCount).padStart(3, '0')}.jpg
- Total frames: ${frameCount}
- Hero section: Full viewport (100vw × 100vh) with scroll-driven frame animation
${imageUrlsBlock}

Generate the complete HTML file with inline CSS and JavaScript. Start directly with <!DOCTYPE html> and include no explanations.`;

    // Use the LLM to generate the HTML
    const messages = [
      {
        role: 'user' as const,
        content: userMessage,
      },
    ];

    console.log('[LANDING-PAGE] Calling LLM to generate HTML...');

    const result = await streamText(
      messages,
      context.cloudflare.env,
      {
        system: systemPrompt,
        maxTokens: 16000, // Large enough for complete HTML file
      },
      projectId,
      'custom',
      false, // Don't enable cloud tools
      undefined,
      request
    );

    // Stream the response back to the client
    return result.toDataStreamResponse();

  } catch (error: any) {
    console.error('[LANDING-PAGE] Error:', error);
    return json(
      { success: false, error: error.message || 'Failed to generate landing page' },
      { status: 500 }
    );
  }
}

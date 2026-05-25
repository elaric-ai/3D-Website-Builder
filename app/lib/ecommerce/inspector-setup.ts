/**
 * Inspector Setup for Ecommerce Design Mode
 * Injects Bolt Inspector into the running ecommerce app
 * Allows users to hover/click components and ask AI to customize
 */

/**
 * Generate inspector injection script
 * This script will be injected into the ecommerce app's HTML
 */
export function generateInspectorInjectionScript(): string {
  return `
<script>
  // Bolt Inspector Injection for Ecommerce Design Mode
  window.__BOLT_INSPECTOR_ENABLED__ = true;
  window.__BOLT_INSPECTOR_MODE__ = 'design';
  
  console.log('[INSPECTOR] Bolt Inspector injected for design mode');
  console.log('[INSPECTOR] Hover over components to inspect');
  console.log('[INSPECTOR] Click to select and ask AI to customize');
  
  // Load inspector module
  const script = document.createElement('script');
  script.src = '/__inspector__/module.js';
  script.async = true;
  document.head.appendChild(script);
</script>
  `.trim();
}

/**
 * Generate middleware to inject inspector into HTML responses
 */
export function generateInspectorMiddleware(): string {
  return `
// Inspector Injection Middleware
export function injectInspector(html) {
  if (!html.includes('__BOLT_INSPECTOR_ENABLED__')) {
    const inspectorScript = \`
      <script>
        window.__BOLT_INSPECTOR_ENABLED__ = true;
        window.__BOLT_INSPECTOR_MODE__ = 'design';
        console.log('[INSPECTOR] Bolt Inspector enabled for design mode');
      </script>
    \`;
    return html.replace('</head>', inspectorScript + '</head>');
  }
  return html;
}
  `.trim();
}

/**
 * Check if inspector is already injected
 */
export function isInspectorInjected(html: string): boolean {
  return html.includes('__BOLT_INSPECTOR_ENABLED__') || html.includes('/__inspector__/module.js');
}

/**
 * Generate inspector configuration for ecommerce
 */
export function generateInspectorConfig(): Record<string, unknown> {
  return {
    enabled: true,
    mode: 'design',
    features: {
      hover: true,
      click: true,
      inspect: true,
      edit: true,
      suggest: true,
    },
    components: {
      trackHover: true,
      showBoundingBox: true,
      highlightOnSelect: true,
    },
    ai: {
      enabled: true,
      suggestions: true,
      autoFix: false, // Require user confirmation
    },
  };
}

/**
 * Generate inspector activation command
 * This can be sent to the running app to activate inspector
 */
export function generateInspectorActivationCommand(): string {
  return `
window.__BOLT_INSPECTOR_ACTIVE__ = true;
window.dispatchEvent(new CustomEvent('bolt-inspector-activate', {
  detail: {
    mode: 'design',
    timestamp: Date.now()
  }
}));
console.log('[INSPECTOR] Inspector activated for design mode');
  `.trim();
}

/**
 * Generate component inspection helper
 */
export function generateComponentInspectionHelper(): string {
  return `
// Component Inspection Helper
window.__inspectComponent = function(element) {
  const rect = element.getBoundingClientRect();
  const styles = window.getComputedStyle(element);
  
  return {
    tag: element.tagName.toLowerCase(),
    id: element.id,
    classes: element.className,
    styles: {
      color: styles.color,
      backgroundColor: styles.backgroundColor,
      fontSize: styles.fontSize,
      padding: styles.padding,
      margin: styles.margin,
      width: styles.width,
      height: styles.height,
    },
    position: {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    },
    html: element.outerHTML.substring(0, 200),
  };
};

// Listen for component selection
document.addEventListener('click', function(e) {
  if (window.__BOLT_INSPECTOR_ACTIVE__) {
    e.preventDefault();
    e.stopPropagation();
    
    const inspection = window.__inspectComponent(e.target);
    window.dispatchEvent(new CustomEvent('bolt-component-selected', {
      detail: inspection
    }));
    
    console.log('[INSPECTOR] Component selected:', inspection);
  }
}, true);
  `.trim();
}

/**
 * Generate design mode activation instructions
 */
export function generateDesignModeInstructions(): string {
  return `
🎨 Design Mode Activated
========================

You can now customize your ecommerce store visually:

1. **Hover** over any component to see it highlighted
2. **Click** on a component to select it
3. **Ask AI** to customize it:
   - "Make this button blue"
   - "Change the header color to navy"
   - "Update the product card styling"
   - "Make the text larger"

4. **Live Preview** - Changes appear instantly

5. **Inspector Info** - See component details:
   - Current styles
   - Colors, fonts, spacing
   - Component hierarchy

Examples:
- "Change the hero section background to a gradient"
- "Make the navigation bar sticky"
- "Update the product card shadows"
- "Change the footer text color"

Type your customization request and I'll update the design!
  `.trim();
}

/**
 * Check if app is ready for inspector injection
 */
export function isAppReadyForInspector(devServerUrl: string): boolean {
  // Check if URL is valid and accessible
  return (
    devServerUrl &&
    (devServerUrl.includes('localhost') || devServerUrl.includes('127.0.0.1')) &&
    devServerUrl.includes(':')
  );
}

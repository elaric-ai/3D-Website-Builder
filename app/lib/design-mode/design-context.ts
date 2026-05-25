/**
 * Design Context Generator
 * 
 * Generates context about the currently selected element for AI
 */

export interface SelectedElementInfo {
  componentName: string;
  elementType: string;
  file?: string;
  line?: number;
  fileContent?: string; // NEW: Include actual file content
  styles: {
    className: string;
    spacing: Record<string, string>;
    typography: Record<string, string>;
    layout: Record<string, string>;
    appearance: Record<string, string>;
  };
}

export class DesignContextGenerator {
  /**
   * Generate design mode context string for AI (includes full file content)
   */
  generateContext(selectedElement: SelectedElementInfo | null): string {
    if (!selectedElement) {
      return '';
    }

    const { componentName, elementType, file, line, fileContent, styles } = selectedElement;

    // Extract key style properties
    const keyStyles: string[] = [];

    // Add className if present
    if (styles.className) {
      keyStyles.push(`- className: "${styles.className}"`);
    }

    // Add important visual properties
    if (styles.appearance.backgroundColor && styles.appearance.backgroundColor !== 'rgba(0, 0, 0, 0)') {
      keyStyles.push(`- backgroundColor: ${styles.appearance.backgroundColor}`);
    }

    if (styles.typography.color) {
      keyStyles.push(`- color: ${styles.typography.color}`);
    }

    if (styles.typography.fontSize) {
      keyStyles.push(`- fontSize: ${styles.typography.fontSize}`);
    }

    if (styles.typography.fontWeight && styles.typography.fontWeight !== '400') {
      keyStyles.push(`- fontWeight: ${styles.typography.fontWeight}`);
    }

    // Add spacing if non-zero
    const hasSpacing = Object.values(styles.spacing).some(v => v !== '0px');
    if (hasSpacing) {
      if (styles.spacing.paddingTop !== '0px' || styles.spacing.paddingRight !== '0px') {
        keyStyles.push(`- padding: ${styles.spacing.paddingTop} ${styles.spacing.paddingRight} ${styles.spacing.paddingBottom} ${styles.spacing.paddingLeft}`);
      }
      if (styles.spacing.marginTop !== '0px' || styles.spacing.marginRight !== '0px') {
        keyStyles.push(`- margin: ${styles.spacing.marginTop} ${styles.spacing.marginRight} ${styles.spacing.marginBottom} ${styles.spacing.marginLeft}`);
      }
    }

    // Add layout properties
    if (styles.layout.display && styles.layout.display !== 'inline') {
      keyStyles.push(`- display: ${styles.layout.display}`);
    }

    if (styles.layout.width && styles.layout.width !== 'auto') {
      keyStyles.push(`- width: ${styles.layout.width}`);
    }

    if (styles.layout.height && styles.layout.height !== 'auto') {
      keyStyles.push(`- height: ${styles.layout.height}`);
    }

    // Add appearance properties
    if (styles.appearance.borderRadius && styles.appearance.borderRadius !== '0px') {
      keyStyles.push(`- borderRadius: ${styles.appearance.borderRadius}`);
    }

    if (styles.appearance.borderWidth && styles.appearance.borderWidth !== '0px') {
      keyStyles.push(`- borderWidth: ${styles.appearance.borderWidth}`);
    }

    // Build the context string
    const fileInfo = file && line ? `\nFile: ${file}, Line: ${line}` : '';
    const stylesInfo = keyStyles.length > 0 ? `\nCurrent Styles:\n${keyStyles.join('\n')}` : '';
    
    // Include FULL file content for AI context (not displayed to user)
    // Use special markers to indicate content that should be hidden in UI
    const fileContentInfo = fileContent ? `\n\n<!-- DESIGN_MODE_FILE_CONTENT_START -->\nCurrent File Content:\n\`\`\`\n${fileContent}\n\`\`\`\n<!-- DESIGN_MODE_FILE_CONTENT_END -->` : '';

    return `
[DESIGN MODE ACTIVE]
Selected Element: <${elementType}> (${componentName})${fileInfo}${stylesInfo}${fileContentInfo}

The user wants to modify this element's appearance. Understand their request and update the element accordingly.
`.trim();
  }

  /**
   * Generate design mode context for UI display (no file content shown)
   */
  generateDisplayContext(selectedElement: SelectedElementInfo | null): string {
    if (!selectedElement) {
      return '';
    }

    const { componentName, elementType, file, line, styles } = selectedElement;

    // Extract key style properties
    const keyStyles: string[] = [];

    // Add className if present
    if (styles.className) {
      keyStyles.push(`- className: "${styles.className}"`);
    }

    // Add important visual properties
    if (styles.appearance.backgroundColor && styles.appearance.backgroundColor !== 'rgba(0, 0, 0, 0)') {
      keyStyles.push(`- backgroundColor: ${styles.appearance.backgroundColor}`);
    }

    if (styles.typography.color) {
      keyStyles.push(`- color: ${styles.typography.color}`);
    }

    if (styles.typography.fontSize) {
      keyStyles.push(`- fontSize: ${styles.typography.fontSize}`);
    }

    if (styles.typography.fontWeight && styles.typography.fontWeight !== '400') {
      keyStyles.push(`- fontWeight: ${styles.typography.fontWeight}`);
    }

    // Add spacing if non-zero
    const hasSpacing = Object.values(styles.spacing).some(v => v !== '0px');
    if (hasSpacing) {
      if (styles.spacing.paddingTop !== '0px' || styles.spacing.paddingRight !== '0px') {
        keyStyles.push(`- padding: ${styles.spacing.paddingTop} ${styles.spacing.paddingRight} ${styles.spacing.paddingBottom} ${styles.spacing.paddingLeft}`);
      }
      if (styles.spacing.marginTop !== '0px' || styles.spacing.marginRight !== '0px') {
        keyStyles.push(`- margin: ${styles.spacing.marginTop} ${styles.spacing.marginRight} ${styles.spacing.marginBottom} ${styles.spacing.marginLeft}`);
      }
    }

    // Add layout properties
    if (styles.layout.display && styles.layout.display !== 'inline') {
      keyStyles.push(`- display: ${styles.layout.display}`);
    }

    if (styles.layout.width && styles.layout.width !== 'auto') {
      keyStyles.push(`- width: ${styles.layout.width}`);
    }

    if (styles.layout.height && styles.layout.height !== 'auto') {
      keyStyles.push(`- height: ${styles.layout.height}`);
    }

    // Add appearance properties
    if (styles.appearance.borderRadius && styles.appearance.borderRadius !== '0px') {
      keyStyles.push(`- borderRadius: ${styles.appearance.borderRadius}`);
    }

    if (styles.appearance.borderWidth && styles.appearance.borderWidth !== '0px') {
      keyStyles.push(`- borderWidth: ${styles.appearance.borderWidth}`);
    }

    // Build the display context string (NO file content)
    const fileInfo = file && line ? `\nFile: ${file}, Line: ${line}` : '';
    const stylesInfo = keyStyles.length > 0 ? `\nCurrent Styles:\n${keyStyles.join('\n')}` : '';

    return `
[DESIGN MODE ACTIVE]
Selected Element: <${elementType}> (${componentName})${fileInfo}${stylesInfo}

Ready to customize this element. What would you like to change?
`.trim();
  }

  /**
   * Check if a message is a design-related request
   */
  isDesignRequest(message: string): boolean {
    const designKeywords = [
      'make it',
      'change color',
      'bigger',
      'smaller',
      'add space',
      'remove space',
      'center',
      'align',
      'bold',
      'italic',
      'round',
      'border',
      'background',
      'padding',
      'margin',
      'font',
      'size',
      'width',
      'height',
    ];

    const lowerMessage = message.toLowerCase();
    return designKeywords.some(keyword => lowerMessage.includes(keyword));
  }
}

export const designContextGenerator = new DesignContextGenerator();

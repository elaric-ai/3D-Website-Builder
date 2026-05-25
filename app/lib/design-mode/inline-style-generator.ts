/**
 * Inline Style Generator
 * 
 * Generates inline React styles (style={{ ... }}) as fallback when Tailwind is not available
 */

import type { StyleChanges } from './tailwind-generator';

export class InlineStyleGenerator {
  /**
   * Generate inline style object from style changes
   */
  generateStyles(changes: StyleChanges): Record<string, string> {
    const styles: Record<string, string> = {};
    
    // Spacing - convert to camelCase
    if (changes.marginTop) styles.marginTop = changes.marginTop;
    if (changes.marginRight) styles.marginRight = changes.marginRight;
    if (changes.marginBottom) styles.marginBottom = changes.marginBottom;
    if (changes.marginLeft) styles.marginLeft = changes.marginLeft;
    if (changes.paddingTop) styles.paddingTop = changes.paddingTop;
    if (changes.paddingRight) styles.paddingRight = changes.paddingRight;
    if (changes.paddingBottom) styles.paddingBottom = changes.paddingBottom;
    if (changes.paddingLeft) styles.paddingLeft = changes.paddingLeft;
    
    // Typography
    if (changes.fontSize) styles.fontSize = changes.fontSize;
    if (changes.fontWeight) styles.fontWeight = changes.fontWeight;
    if (changes.lineHeight) styles.lineHeight = changes.lineHeight;
    if (changes.textAlign) styles.textAlign = changes.textAlign;
    if (changes.color) styles.color = changes.color;
    if (changes.letterSpacing) styles.letterSpacing = changes.letterSpacing;
    
    // Layout
    if (changes.display) styles.display = changes.display;
    if (changes.width) styles.width = changes.width;
    if (changes.height) styles.height = changes.height;
    if (changes.flexDirection) styles.flexDirection = changes.flexDirection;
    if (changes.justifyContent) styles.justifyContent = changes.justifyContent;
    if (changes.alignItems) styles.alignItems = changes.alignItems;
    if (changes.gap) styles.gap = changes.gap;
    
    // Appearance
    if (changes.backgroundColor) styles.backgroundColor = changes.backgroundColor;
    if (changes.borderWidth) styles.borderWidth = changes.borderWidth;
    if (changes.borderRadius) styles.borderRadius = changes.borderRadius;
    if (changes.borderColor) styles.borderColor = changes.borderColor;
    if (changes.opacity) styles.opacity = changes.opacity;
    
    return styles;
  }
  
  /**
   * Convert style object to inline style string for JSX
   */
  stylesToString(styles: Record<string, string>): string {
    const entries = Object.entries(styles);
    
    if (entries.length === 0) {
      return '{}';
    }
    
    const styleStrings = entries.map(([key, value]) => {
      // Quote string values
      const quotedValue = value.includes(' ') || !value.match(/^[\d.]+[a-z%]*$/i)
        ? `'${value}'`
        : value;
      
      return `${key}: ${quotedValue}`;
    });
    
    return `{ ${styleStrings.join(', ')} }`;
  }
}

export const inlineStyleGenerator = new InlineStyleGenerator();

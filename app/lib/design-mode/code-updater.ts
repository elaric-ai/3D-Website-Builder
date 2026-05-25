/**
 * Code Updater
 * 
 * Updates source files with new Tailwind classes using Babel AST manipulation
 */

import type { WebContainer } from '@webcontainer/api';

export interface CodeUpdateOptions {
  file: string;
  line: number;
  column?: number;
  newClasses?: string[]; // For Tailwind mode
  newStyles?: Record<string, string>; // For inline style mode
  mergeWithExisting?: boolean;
  existingClassName?: string; // Hint to find the right element
  elementType?: string; // HTML tag name (button, div, span, etc.)
  useTailwind?: boolean; // Whether to use Tailwind classes or inline styles
}

export interface CodeUpdateResult {
  success: boolean;
  message: string;
  error?: string;
}

export class CodeUpdater {
  private webcontainer: Promise<WebContainer>;

  constructor(webcontainerPromise: Promise<WebContainer>) {
    this.webcontainer = webcontainerPromise;
  }

  /**
   * Update element's className in source file
   */
  async updateElementClasses(options: CodeUpdateOptions): Promise<CodeUpdateResult> {
    const { 
      file, 
      line, 
      newClasses, 
      newStyles,
      mergeWithExisting = false, 
      existingClassName, 
      elementType,
      useTailwind = true 
    } = options;

    try {
      // Normalize file path - remove /home/project prefix if present
      const normalizedFile = this.normalizeFilePath(file);
      
      console.log('[CodeUpdater] Starting update:', { 
        originalFile: file,
        normalizedFile,
        line, 
        newClasses 
      });

      // Read file from WebContainer
      const webcontainer = await this.webcontainer;
      const content = await webcontainer.fs.readFile(normalizedFile, 'utf-8');

      console.log('[CodeUpdater] File read successfully, length:', content.length);

      // Parse and update based on mode
      let updatedContent: string | null;
      
      if (useTailwind && newClasses) {
        // Tailwind mode: update className attribute
        updatedContent = await this.updateClassNameInCode(
          content,
          line,
          newClasses,
          mergeWithExisting,
          existingClassName,
          elementType
        );
      } else if (newStyles) {
        // Inline style mode: update style attribute
        updatedContent = await this.updateInlineStyleInCode(
          content,
          line,
          newStyles,
          mergeWithExisting,
          existingClassName,
          elementType
        );
      } else {
        return {
          success: false,
          message: 'No classes or styles provided',
          error: 'Either newClasses or newStyles must be provided'
        };
      }

      if (!updatedContent) {
        return {
          success: false,
          message: 'Failed to update code',
          error: 'Could not find element at specified line'
        };
      }

      // Write back to WebContainer
      await webcontainer.fs.writeFile(normalizedFile, updatedContent);

      console.log('[CodeUpdater] File updated successfully');

      return {
        success: true,
        message: `Updated ${normalizedFile} with new classes`
      };

    } catch (error) {
      console.error('[CodeUpdater] Error:', error);
      return {
        success: false,
        message: 'Failed to update code',
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Normalize file path for WebContainer
   * Removes /home/project prefix and ensures path starts with /
   */
  private normalizeFilePath(filePath: string): string {
    // Remove /home/project prefix (can appear multiple times due to duplication)
    let normalized = filePath.replace(/^(\/home\/project)+/, '');
    
    // Ensure path starts with /
    if (!normalized.startsWith('/')) {
      normalized = '/' + normalized;
    }
    
    return normalized;
  }

  /**
   * Update className in code using simple string manipulation
   * This is a safer approach than AST parsing for now
   */
  private async updateClassNameInCode(
    content: string,
    targetLine: number,
    newClasses: string[],
    mergeWithExisting: boolean,
    existingClassName?: string,
    elementType?: string
  ): Promise<string | null> {
    const lines = content.split('\n');
    
    // Line numbers are 1-indexed, array is 0-indexed
    const lineIndex = targetLine - 1;
    
    if (lineIndex < 0 || lineIndex >= lines.length) {
      console.error('[CodeUpdater] Line number out of range:', targetLine);
      return null;
    }

    // Search for JSX tag starting from target line, going backwards first, then forward
    // This handles cases where the line number points to content inside the tag
    let foundLineIndex = -1;
    let foundLine = '';
    
    // Search up to 5 lines before and 5 lines after the target line
    const searchStart = Math.max(0, lineIndex - 5);
    const searchEnd = Math.min(lines.length - 1, lineIndex + 5);
    
    console.log('[CodeUpdater] Searching for element:', { elementType, existingClassName });
    console.log('[CodeUpdater] Search range: lines', searchStart + 1, 'to', searchEnd + 1);
    
    let fallbackLineIndex = -1;
    let fallbackLine = '';
    
    // First search backwards from target line
    for (let i = lineIndex; i >= searchStart; i--) {
      const line = lines[i];
      
      // Look for opening JSX tag and extract tag name
      const tagMatch = line.match(/<(\w+)[^>]*/);
      if (tagMatch) {
        const tagName = tagMatch[1];
        console.log('[CodeUpdater] Found JSX tag at line', i + 1, ':', line.trim(), '| Tag:', tagName);
        
        // Check if element type matches (if provided)
        if (elementType && tagName.toLowerCase() !== elementType.toLowerCase()) {
          console.log('[CodeUpdater] ✗ Element type mismatch:', tagName, 'vs', elementType);
          continue; // Skip this tag, wrong element type
        }
        
        // Store first matching tag type as fallback
        if (fallbackLineIndex === -1) {
          fallbackLineIndex = i;
          fallbackLine = line;
        }
        
        // If we have existingClassName, verify it matches
        if (existingClassName) {
          const classNameMatch = line.match(/className\s*=\s*["']([^"']*)["']/);
          if (classNameMatch) {
            const lineClasses = classNameMatch[1];
            console.log('[CodeUpdater] Line has className:', lineClasses);
            
            // Check if the existing classes match (at least partially)
            const existingClassArray = existingClassName.split(/\s+/).filter(c => c);
            const lineClassArray = lineClasses.split(/\s+/).filter(c => c);
            
            console.log('[CodeUpdater] Comparing:', existingClassArray, 'vs', lineClassArray);
            
            // Check if ALL classes from existingClassName are present in the line
            // This ensures we match the exact element, not just similar ones
            const allMatch = existingClassArray.every(c => lineClassArray.includes(c));
            
            if (allMatch) {
              foundLineIndex = i;
              foundLine = line;
              console.log('[CodeUpdater] ✓ Found matching JSX tag at line', i + 1);
              break;
            } else {
              console.log('[CodeUpdater] ✗ className mismatch, continuing search');
              continue; // Keep searching
            }
          } else {
            console.log('[CodeUpdater] No className attribute found on this tag');
            // Tag has no className - if we matched element type, this might be it
            if (elementType && tagName.toLowerCase() === elementType.toLowerCase()) {
              console.log('[CodeUpdater] Element type matches and no className, using this tag');
              foundLineIndex = i;
              foundLine = line;
              break;
            }
            continue;
          }
        } else {
          // No className hint, use first tag of matching type
          foundLineIndex = i;
          foundLine = line;
          console.log('[CodeUpdater] No className hint, using first matching tag at line', i + 1);
          break;
        }
      }
    }
    
    // If not found backwards, search forward
    if (foundLineIndex === -1) {
      console.log('[CodeUpdater] Not found backwards, searching forward...');
      
      for (let i = lineIndex + 1; i <= searchEnd; i++) {
        const line = lines[i];
        
        // Look for opening JSX tag and extract tag name
        const tagMatch = line.match(/<(\w+)[^>]*/);
        if (tagMatch) {
          const tagName = tagMatch[1];
          console.log('[CodeUpdater] Found JSX tag at line', i + 1, ':', line.trim(), '| Tag:', tagName);
          
          // Check if element type matches (if provided)
          if (elementType && tagName.toLowerCase() !== elementType.toLowerCase()) {
            console.log('[CodeUpdater] ✗ Element type mismatch:', tagName, 'vs', elementType);
            continue; // Skip this tag, wrong element type
          }
          
          // Store first matching tag type as fallback
          if (fallbackLineIndex === -1) {
            fallbackLineIndex = i;
            fallbackLine = line;
          }
          
          // If we have existingClassName, verify it matches
          if (existingClassName) {
            const classNameMatch = line.match(/className\s*=\s*["']([^"']*)["']/);
            if (classNameMatch) {
              const lineClasses = classNameMatch[1];
              console.log('[CodeUpdater] Line has className:', lineClasses);
              
              // Check if the existing classes match (at least partially)
              const existingClassArray = existingClassName.split(/\s+/).filter(c => c);
              const lineClassArray = lineClasses.split(/\s+/).filter(c => c);
              
              console.log('[CodeUpdater] Comparing:', existingClassArray, 'vs', lineClassArray);
              
              // Check if ALL classes from existingClassName are present in the line
              // This ensures we match the exact element, not just similar ones
              const allMatch = existingClassArray.every(c => lineClassArray.includes(c));
              
              if (allMatch) {
                foundLineIndex = i;
                foundLine = line;
                console.log('[CodeUpdater] ✓ Found matching JSX tag at line', i + 1);
                break;
              } else {
                console.log('[CodeUpdater] ✗ className mismatch, continuing search');
                continue; // Keep searching
              }
            } else {
              console.log('[CodeUpdater] No className attribute found on this tag');
              // Tag has no className - if we matched element type, this might be it
              if (elementType && tagName.toLowerCase() === elementType.toLowerCase()) {
                console.log('[CodeUpdater] Element type matches and no className, using this tag');
                foundLineIndex = i;
                foundLine = line;
                break;
              }
              continue;
            }
          } else {
            // No className hint, use first tag of matching type
            foundLineIndex = i;
            foundLine = line;
            console.log('[CodeUpdater] No className hint, using first matching tag at line', i + 1);
            break;
          }
        }
      }
    }
    
    // If no exact match found but we have a fallback, use it
    if (foundLineIndex === -1 && fallbackLineIndex !== -1) {
      console.warn('[CodeUpdater] No className match found, using fallback tag at line', fallbackLineIndex + 1);
      foundLineIndex = fallbackLineIndex;
      foundLine = fallbackLine;
    }
    
    if (foundLineIndex === -1) {
      console.error('[CodeUpdater] Could not find JSX tag near line', targetLine);
      console.error('[CodeUpdater] Searched lines', searchStart + 1, 'to', lineIndex + 1);
      return null;
    }

    const line = foundLine;
    console.log('[CodeUpdater] Target line:', line);

    // Try to find and update className attribute
    const classNameRegex = /className\s*=\s*["']([^"']*)["']/;
    const classNameMatch = line.match(classNameRegex);

    if (classNameMatch) {
      // Found className attribute
      const existingClasses = classNameMatch[1];
      console.log('[CodeUpdater] Found existing className:', existingClasses);

      let finalClasses: string;
      if (mergeWithExisting) {
        // Merge new classes with existing
        const existingClassArray = existingClasses.split(/\s+/).filter(c => c);
        
        // Remove any existing classes that conflict with new ones
        // For example, if adding bg-[#xxx], remove old bg-[#yyy]
        const filteredExisting = existingClassArray.filter(existingClass => {
          // Check if any new class conflicts with this existing class
          return !newClasses.some(newClass => {
            // Same property conflict detection
            const existingPrefix = existingClass.split('-')[0];
            const newPrefix = newClass.split('-')[0];
            
            // If both are background classes, remove the old one
            if (existingPrefix === 'bg' && newPrefix === 'bg') {
              console.log('[CodeUpdater] Removing conflicting bg class:', existingClass);
              return true;
            }
            
            // Add more conflict detection as needed
            // text-* colors, border-* colors, etc.
            if (existingPrefix === 'text' && newPrefix === 'text' && 
                existingClass.includes('[#') && newClass.includes('[#')) {
              console.log('[CodeUpdater] Removing conflicting text color:', existingClass);
              return true;
            }
            
            return false;
          });
        });
        
        const mergedClasses = [...filteredExisting, ...newClasses];
        finalClasses = mergedClasses.join(' ');
      } else {
        // Replace with new classes
        finalClasses = newClasses.join(' ');
      }

      console.log('[CodeUpdater] Final classes:', finalClasses);

      // Replace the className value
      lines[foundLineIndex] = line.replace(classNameRegex, `className="${finalClasses}"`);
    } else {
      // No className found, try to add it
      console.log('[CodeUpdater] No className found, attempting to add');

      // Look for opening tag on this line
      const tagMatch = line.match(/<(\w+)([^>]*)(\/?>)/);
      
      if (tagMatch) {
        const [fullMatch, tagName, attributes, closing] = tagMatch;
        const newClassName = ` className="${newClasses.join(' ')}"`;
        
        // Insert className before closing
        const updatedTag = `<${tagName}${attributes}${newClassName}${closing}`;
        lines[foundLineIndex] = line.replace(fullMatch, updatedTag);
        
        console.log('[CodeUpdater] Added className to tag');
      } else {
        console.error('[CodeUpdater] Could not find JSX tag on line');
        return null;
      }
    }

    return lines.join('\n');
  }

  /**
   * Validate that the updated code is syntactically correct
   * This is a basic check - just ensures we didn't break the file
   */
  private validateCode(content: string): boolean {
    // Basic validation: check for balanced brackets
    const openBrackets = (content.match(/{/g) || []).length;
    const closeBrackets = (content.match(/}/g) || []).length;
    
    if (openBrackets !== closeBrackets) {
      console.error('[CodeUpdater] Unbalanced brackets detected');
      return false;
    }

    return true;
  }

  /**
   * Update inline style in code
   */
  private async updateInlineStyleInCode(
    content: string,
    targetLine: number,
    newStyles: Record<string, string>,
    mergeWithExisting: boolean,
    existingClassName?: string,
    elementType?: string
  ): Promise<string | null> {
    const lines = content.split('\n');
    const lineIndex = targetLine - 1;
    
    if (lineIndex < 0 || lineIndex >= lines.length) {
      console.error('[CodeUpdater] Line number out of range:', targetLine);
      return null;
    }

    // Find the JSX tag (same logic as className updater)
    let foundLineIndex = -1;
    let foundLine = '';
    
    const searchStart = Math.max(0, lineIndex - 5);
    const searchEnd = Math.min(lines.length - 1, lineIndex + 5);
    
    console.log('[CodeUpdater] Searching for element (inline style mode):', { elementType, existingClassName });
    
    // Search backwards first
    for (let i = lineIndex; i >= searchStart; i--) {
      const line = lines[i];
      const tagMatch = line.match(/<(\w+)[^>]*/);
      
      if (tagMatch) {
        const tagName = tagMatch[1];
        
        if (elementType && tagName.toLowerCase() !== elementType.toLowerCase()) {
          continue;
        }
        
        if (existingClassName) {
          const classNameMatch = line.match(/className\s*=\s*["']([^"']*)["']/);
          if (classNameMatch) {
            const lineClasses = classNameMatch[1];
            const existingClassArray = existingClassName.split(/\s+/).filter(c => c);
            const lineClassArray = lineClasses.split(/\s+/).filter(c => c);
            const allMatch = existingClassArray.every(c => lineClassArray.includes(c));
            
            if (allMatch) {
              foundLineIndex = i;
              foundLine = line;
              break;
            }
          }
        } else {
          foundLineIndex = i;
          foundLine = line;
          break;
        }
      }
    }
    
    // Search forward if not found
    if (foundLineIndex === -1) {
      for (let i = lineIndex + 1; i <= searchEnd; i++) {
        const line = lines[i];
        const tagMatch = line.match(/<(\w+)[^>]*/);
        
        if (tagMatch) {
          const tagName = tagMatch[1];
          
          if (elementType && tagName.toLowerCase() !== elementType.toLowerCase()) {
            continue;
          }
          
          foundLineIndex = i;
          foundLine = line;
          break;
        }
      }
    }
    
    if (foundLineIndex === -1) {
      console.error('[CodeUpdater] Could not find JSX tag');
      return null;
    }

    const line = foundLine;
    console.log('[CodeUpdater] Updating inline style at line', foundLineIndex + 1);

    // Check if style attribute exists
    const styleMatch = line.match(/style\s*=\s*\{\{([^}]*)\}\}/);
    
    if (styleMatch) {
      // Has existing style attribute
      console.log('[CodeUpdater] Found existing style attribute');
      
      if (mergeWithExisting) {
        // Parse existing styles and merge
        const existingStyleStr = styleMatch[1];
        const existingStyles = this.parseInlineStyles(existingStyleStr);
        
        // Remove conflicting properties
        const filteredExisting = { ...existingStyles };
        Object.keys(newStyles).forEach(key => {
          // Remove conflicting properties (e.g., both backgroundColor)
          if (key in filteredExisting) {
            console.log('[CodeUpdater] Removing conflicting style:', key);
            delete filteredExisting[key];
          }
        });
        
        const mergedStyles = { ...filteredExisting, ...newStyles };
        const styleString = this.stringifyInlineStyles(mergedStyles);
        
        lines[foundLineIndex] = line.replace(/style\s*=\s*\{\{[^}]*\}\}/, `style={{${styleString}}}`);
      } else {
        // Replace with new styles
        const styleString = this.stringifyInlineStyles(newStyles);
        lines[foundLineIndex] = line.replace(/style\s*=\s*\{\{[^}]*\}\}/, `style={{${styleString}}}`);
      }
    } else {
      // No style attribute, add it
      console.log('[CodeUpdater] Adding new style attribute');
      
      const tagMatch = line.match(/<(\w+)([^>]*)(\/?>)/);
      if (tagMatch) {
        const [fullMatch, tagName, attributes, closing] = tagMatch;
        const styleString = this.stringifyInlineStyles(newStyles);
        const newStyle = ` style={{${styleString}}}`;
        
        const updatedTag = `<${tagName}${attributes}${newStyle}${closing}`;
        lines[foundLineIndex] = line.replace(fullMatch, updatedTag);
      } else {
        console.error('[CodeUpdater] Could not find JSX tag to add style');
        return null;
      }
    }

    return lines.join('\n');
  }

  /**
   * Parse inline style string to object
   */
  private parseInlineStyles(styleStr: string): Record<string, string> {
    const styles: Record<string, string> = {};
    
    // Split by comma, but be careful with values that contain commas
    const parts = styleStr.split(',').map(s => s.trim());
    
    for (const part of parts) {
      const colonIndex = part.indexOf(':');
      if (colonIndex > 0) {
        const key = part.substring(0, colonIndex).trim();
        let value = part.substring(colonIndex + 1).trim();
        
        // Remove quotes
        value = value.replace(/^['"]|['"]$/g, '');
        
        styles[key] = value;
      }
    }
    
    return styles;
  }

  /**
   * Stringify inline styles object
   */
  private stringifyInlineStyles(styles: Record<string, string>): string {
    const entries = Object.entries(styles);
    
    if (entries.length === 0) {
      return '';
    }
    
    const styleStrings = entries.map(([key, value]) => {
      // Quote string values
      const quotedValue = `'${value}'`;
      return ` ${key}: ${quotedValue}`;
    });
    
    return styleStrings.join(',');
  }
}

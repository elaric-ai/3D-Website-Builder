/**
 * Tailwind Class Generator
 * 
 * Converts CSS style values to Tailwind utility classes
 */

export interface StyleChanges {
  // Spacing
  marginTop?: string;
  marginRight?: string;
  marginBottom?: string;
  marginLeft?: string;
  paddingTop?: string;
  paddingRight?: string;
  paddingBottom?: string;
  paddingLeft?: string;
  
  // Typography
  fontSize?: string;
  fontWeight?: string;
  lineHeight?: string;
  textAlign?: string;
  color?: string;
  letterSpacing?: string;
  
  // Layout
  display?: string;
  width?: string;
  height?: string;
  flexDirection?: string;
  justifyContent?: string;
  alignItems?: string;
  gap?: string;
  
  // Appearance
  backgroundColor?: string;
  borderWidth?: string;
  borderRadius?: string;
  borderColor?: string;
  opacity?: string;
}

export class TailwindGenerator {
  /**
   * Generate Tailwind classes from style changes
   */
  generateClasses(changes: StyleChanges): string[] {
    const classes: string[] = [];
    
    // Spacing
    if (changes.marginTop) classes.push(this.getSpacingClass('mt', changes.marginTop));
    if (changes.marginRight) classes.push(this.getSpacingClass('mr', changes.marginRight));
    if (changes.marginBottom) classes.push(this.getSpacingClass('mb', changes.marginBottom));
    if (changes.marginLeft) classes.push(this.getSpacingClass('ml', changes.marginLeft));
    if (changes.paddingTop) classes.push(this.getSpacingClass('pt', changes.paddingTop));
    if (changes.paddingRight) classes.push(this.getSpacingClass('pr', changes.paddingRight));
    if (changes.paddingBottom) classes.push(this.getSpacingClass('pb', changes.paddingBottom));
    if (changes.paddingLeft) classes.push(this.getSpacingClass('pl', changes.paddingLeft));
    
    // Typography
    if (changes.fontSize) classes.push(this.getFontSizeClass(changes.fontSize));
    if (changes.fontWeight) classes.push(this.getFontWeightClass(changes.fontWeight));
    if (changes.lineHeight) classes.push(this.getLineHeightClass(changes.lineHeight));
    if (changes.textAlign) classes.push(`text-${changes.textAlign}`);
    if (changes.color) classes.push(this.getColorClass('text', changes.color));
    if (changes.letterSpacing) classes.push(this.getLetterSpacingClass(changes.letterSpacing));
    
    // Layout
    if (changes.display) classes.push(this.getDisplayClass(changes.display));
    if (changes.width) classes.push(this.getSizeClass('w', changes.width));
    if (changes.height) classes.push(this.getSizeClass('h', changes.height));
    if (changes.flexDirection) classes.push(this.getFlexDirectionClass(changes.flexDirection));
    if (changes.justifyContent) classes.push(this.getJustifyClass(changes.justifyContent));
    if (changes.alignItems) classes.push(this.getAlignClass(changes.alignItems));
    if (changes.gap) classes.push(this.getSpacingClass('gap', changes.gap));
    
    // Appearance
    if (changes.backgroundColor) classes.push(this.getColorClass('bg', changes.backgroundColor));
    if (changes.borderWidth) classes.push(this.getBorderWidthClass(changes.borderWidth));
    if (changes.borderRadius) classes.push(this.getBorderRadiusClass(changes.borderRadius));
    if (changes.borderColor) classes.push(this.getColorClass('border', changes.borderColor));
    if (changes.opacity) classes.push(this.getOpacityClass(changes.opacity));
    
    return classes.filter(c => c !== '');
  }
  
  /**
   * Convert pixel values to Tailwind spacing scale
   */
  private getSpacingClass(prefix: string, value: string): string {
    const px = parseFloat(value);
    
    // Tailwind spacing scale (1 unit = 0.25rem = 4px)
    const scale: Record<number, string> = {
      0: '0',
      1: '0.5',    // 2px
      2: '0.5',    // 2px
      4: '1',      // 4px
      6: '1.5',    // 6px
      8: '2',      // 8px
      10: '2.5',   // 10px
      12: '3',     // 12px
      14: '3.5',   // 14px
      16: '4',     // 16px
      20: '5',     // 20px
      24: '6',     // 24px
      28: '7',     // 28px
      32: '8',     // 32px
      36: '9',     // 36px
      40: '10',    // 40px
      44: '11',    // 44px
      48: '12',    // 48px
      56: '14',    // 56px
      64: '16',    // 64px
      80: '20',    // 80px
      96: '24',    // 96px
    };
    
    if (scale[px]) {
      return `${prefix}-${scale[px]}`;
    }
    
    // Use arbitrary value for non-standard sizes
    return `${prefix}-[${value}]`;
  }
  
  /**
   * Convert font size to Tailwind class
   */
  private getFontSizeClass(value: string): string {
    const sizeMap: Record<string, string> = {
      '12px': 'text-xs',
      '14px': 'text-sm',
      '16px': 'text-base',
      '18px': 'text-lg',
      '20px': 'text-xl',
      '24px': 'text-2xl',
      '30px': 'text-3xl',
      '36px': 'text-4xl',
      '48px': 'text-5xl',
      '60px': 'text-6xl',
      '72px': 'text-7xl',
      '96px': 'text-8xl',
      '128px': 'text-9xl',
    };
    
    return sizeMap[value] || `text-[${value}]`;
  }
  
  /**
   * Convert font weight to Tailwind class
   */
  private getFontWeightClass(value: string): string {
    const weightMap: Record<string, string> = {
      '100': 'font-thin',
      '200': 'font-extralight',
      '300': 'font-light',
      '400': 'font-normal',
      '500': 'font-medium',
      '600': 'font-semibold',
      '700': 'font-bold',
      '800': 'font-extrabold',
      '900': 'font-black',
      'normal': 'font-normal',
      'bold': 'font-bold',
    };
    
    return weightMap[value] || '';
  }
  
  /**
   * Convert line height to Tailwind class
   */
  private getLineHeightClass(value: string): string {
    const lineHeightMap: Record<string, string> = {
      '1': 'leading-none',
      '1.25': 'leading-tight',
      '1.375': 'leading-snug',
      '1.5': 'leading-normal',
      '1.625': 'leading-relaxed',
      '2': 'leading-loose',
    };
    
    const numValue = parseFloat(value);
    const closest = Object.keys(lineHeightMap).reduce((prev, curr) => {
      return Math.abs(parseFloat(curr) - numValue) < Math.abs(parseFloat(prev) - numValue) ? curr : prev;
    });
    
    return lineHeightMap[closest] || `leading-[${value}]`;
  }
  
  /**
   * Convert letter spacing to Tailwind class
   */
  private getLetterSpacingClass(value: string): string {
    const spacingMap: Record<string, string> = {
      '-0.05em': 'tracking-tighter',
      '-0.025em': 'tracking-tight',
      '0em': 'tracking-normal',
      '0.025em': 'tracking-wide',
      '0.05em': 'tracking-wider',
      '0.1em': 'tracking-widest',
    };
    
    return spacingMap[value] || `tracking-[${value}]`;
  }
  
  /**
   * Convert color to Tailwind class
   */
  private getColorClass(prefix: string, color: string): string {
    // Try to match common Tailwind colors
    const colorMap: Record<string, string> = {
      'rgb(0, 0, 0)': 'black',
      'rgb(255, 255, 255)': 'white',
      'rgb(239, 68, 68)': 'red-500',
      'rgb(249, 115, 22)': 'orange-500',
      'rgb(234, 179, 8)': 'yellow-500',
      'rgb(34, 197, 94)': 'green-500',
      'rgb(59, 130, 246)': 'blue-500',
      'rgb(168, 85, 247)': 'purple-500',
      'rgb(236, 72, 153)': 'pink-500',
    };
    
    if (colorMap[color]) {
      return `${prefix}-${colorMap[color]}`;
    }
    
    // Convert to hex for arbitrary value
    if (color.startsWith('rgb')) {
      const hex = this.rgbToHex(color);
      return `${prefix}-[${hex}]`;
    }
    
    return `${prefix}-[${color}]`;
  }
  
  /**
   * Convert RGB to hex
   */
  private rgbToHex(rgb: string): string {
    const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) return rgb;
    
    const r = parseInt(match[1]);
    const g = parseInt(match[2]);
    const b = parseInt(match[3]);
    
    return '#' + [r, g, b].map(x => {
      const hex = x.toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    }).join('');
  }
  
  /**
   * Convert display value to Tailwind class
   */
  private getDisplayClass(value: string): string {
    const displayMap: Record<string, string> = {
      'block': 'block',
      'inline': 'inline',
      'inline-block': 'inline-block',
      'flex': 'flex',
      'inline-flex': 'inline-flex',
      'grid': 'grid',
      'inline-grid': 'inline-grid',
      'none': 'hidden',
    };
    
    return displayMap[value] || '';
  }
  
  /**
   * Convert size (width/height) to Tailwind class
   */
  private getSizeClass(prefix: string, value: string): string {
    // Handle percentages
    if (value.endsWith('%')) {
      const percent = parseFloat(value);
      if (percent === 100) return `${prefix}-full`;
      if (percent === 50) return `${prefix}-1/2`;
      if (percent === 33.333333) return `${prefix}-1/3`;
      if (percent === 66.666667) return `${prefix}-2/3`;
      if (percent === 25) return `${prefix}-1/4`;
      if (percent === 75) return `${prefix}-3/4`;
    }
    
    // Handle pixels
    if (value.endsWith('px')) {
      return this.getSpacingClass(prefix, value);
    }
    
    // Handle auto
    if (value === 'auto') return `${prefix}-auto`;
    
    return `${prefix}-[${value}]`;
  }
  
  /**
   * Convert flex direction to Tailwind class
   */
  private getFlexDirectionClass(value: string): string {
    const directionMap: Record<string, string> = {
      'row': 'flex-row',
      'row-reverse': 'flex-row-reverse',
      'column': 'flex-col',
      'column-reverse': 'flex-col-reverse',
    };
    
    return directionMap[value] || '';
  }
  
  /**
   * Convert justify-content to Tailwind class
   */
  private getJustifyClass(value: string): string {
    const justifyMap: Record<string, string> = {
      'flex-start': 'justify-start',
      'flex-end': 'justify-end',
      'center': 'justify-center',
      'space-between': 'justify-between',
      'space-around': 'justify-around',
      'space-evenly': 'justify-evenly',
    };
    
    return justifyMap[value] || '';
  }
  
  /**
   * Convert align-items to Tailwind class
   */
  private getAlignClass(value: string): string {
    const alignMap: Record<string, string> = {
      'flex-start': 'items-start',
      'flex-end': 'items-end',
      'center': 'items-center',
      'baseline': 'items-baseline',
      'stretch': 'items-stretch',
    };
    
    return alignMap[value] || '';
  }
  
  /**
   * Convert border width to Tailwind class
   */
  private getBorderWidthClass(value: string): string {
    const px = parseFloat(value);
    
    if (px === 0) return 'border-0';
    if (px === 1) return 'border';
    if (px === 2) return 'border-2';
    if (px === 4) return 'border-4';
    if (px === 8) return 'border-8';
    
    return `border-[${value}]`;
  }
  
  /**
   * Convert border radius to Tailwind class
   */
  private getBorderRadiusClass(value: string): string {
    const radiusMap: Record<string, string> = {
      '0px': 'rounded-none',
      '2px': 'rounded-sm',
      '4px': 'rounded',
      '6px': 'rounded-md',
      '8px': 'rounded-lg',
      '12px': 'rounded-xl',
      '16px': 'rounded-2xl',
      '24px': 'rounded-3xl',
      '9999px': 'rounded-full',
    };
    
    return radiusMap[value] || `rounded-[${value}]`;
  }
  
  /**
   * Convert opacity to Tailwind class
   */
  private getOpacityClass(value: string): string {
    const opacity = parseFloat(value) * 100;
    
    const opacityMap: Record<number, string> = {
      0: 'opacity-0',
      5: 'opacity-5',
      10: 'opacity-10',
      20: 'opacity-20',
      25: 'opacity-25',
      30: 'opacity-30',
      40: 'opacity-40',
      50: 'opacity-50',
      60: 'opacity-60',
      70: 'opacity-70',
      75: 'opacity-75',
      80: 'opacity-80',
      90: 'opacity-90',
      95: 'opacity-95',
      100: 'opacity-100',
    };
    
    // Find closest match
    const closest = Object.keys(opacityMap).reduce((prev, curr) => {
      return Math.abs(parseInt(curr) - opacity) < Math.abs(parseInt(prev) - opacity) ? curr : prev;
    });
    
    return opacityMap[parseInt(closest)] || `opacity-[${value}]`;
  }
}

export const tailwindGenerator = new TailwindGenerator();

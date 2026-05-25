/**
 * Fallback Thumbnail Generator
 * Creates placeholder thumbnails when screenshot capture fails
 */

import sharp from 'sharp';

export interface FallbackOptions {
  width: number;
  height: number;
  projectName?: string;
  errorType?: 'timeout' | 'network' | 'inaccessible' | 'unknown';
}

export class FallbackThumbnailGenerator {
  
  static async generateFallback(options: FallbackOptions): Promise<Buffer> {
    const { width, height, projectName = 'Project', errorType = 'unknown' } = options;
    
    console.log('[FallbackGenerator] Creating fallback thumbnail:', errorType);
    
    // Create SVG content based on error type
    const svgContent = this.createFallbackSVG(width, height, projectName, errorType);
    
    // Convert SVG to PNG using Sharp
    const buffer = await sharp(Buffer.from(svgContent))
      .png()
      .resize(width, height)
      .toBuffer();
    
    return buffer;
  }
  
  private static createFallbackSVG(
    width: number, 
    height: number, 
    projectName: string, 
    errorType: string
  ): string {
    const colors = this.getColorsForErrorType(errorType);
    
    return `
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style="stop-color:${colors.primary};stop-opacity:1" />
            <stop offset="100%" style="stop-color:${colors.secondary};stop-opacity:1" />
          </linearGradient>
        </defs>
        
        <!-- Background -->
        <rect width="100%" height="100%" fill="url(#grad)"/>
        
        <!-- App-like elements -->
        <rect x="10%" y="15%" width="80%" height="12%" fill="rgba(255,255,255,0.2)" rx="4"/>
        <rect x="10%" y="35%" width="60%" height="30%" fill="rgba(255,255,255,0.15)" rx="8"/>
        <rect x="75%" y="35%" width="15%" height="30%" fill="rgba(255,255,255,0.1)" rx="8"/>
        <rect x="10%" y="70%" width="45%" height="15%" fill="rgba(255,255,255,0.1)" rx="4"/>
        
        <!-- Icon -->
        <circle cx="${width/2}" cy="${height/2 - 20}" r="24" fill="rgba(255,255,255,0.3)"/>
        <text x="${width/2}" y="${height/2 - 15}" text-anchor="middle" fill="white" font-size="20" font-family="Arial">⚠</text>
        
        <!-- Project name -->
        <text x="${width/2}" y="${height/2 + 15}" text-anchor="middle" fill="white" font-size="16" font-family="Arial" font-weight="bold">
          ${this.truncateText(projectName, 20)}
        </text>
        
        <!-- Error message -->
        <text x="${width/2}" y="${height/2 + 35}" text-anchor="middle" fill="rgba(255,255,255,0.8)" font-size="12" font-family="Arial">
          ${this.getErrorMessage(errorType)}
        </text>
      </svg>
    `;
  }
  
  private static getColorsForErrorType(errorType: string): { primary: string; secondary: string } {
    switch (errorType) {
      case 'timeout':
        return { primary: '#f59e0b', secondary: '#d97706' }; // Amber
      case 'network':
        return { primary: '#ef4444', secondary: '#dc2626' }; // Red
      case 'inaccessible':
        return { primary: '#6b7280', secondary: '#4b5563' }; // Gray
      default:
        return { primary: '#8b5cf6', secondary: '#7c3aed' }; // Purple
    }
  }
  
  private static getErrorMessage(errorType: string): string {
    switch (errorType) {
      case 'timeout':
        return 'Preview Loading...';
      case 'network':
        return 'Network Error';
      case 'inaccessible':
        return 'Preview Unavailable';
      default:
        return 'Preview Pending';
    }
  }
  
  private static truncateText(text: string, maxLength: number): string {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength - 3) + '...';
  }
}
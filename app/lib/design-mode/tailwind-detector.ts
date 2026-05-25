/**
 * Tailwind Detector
 * 
 * Detects if Tailwind CSS is installed and configured in the project
 */

import type { WebContainer } from '@webcontainer/api';

export class TailwindDetector {
  private webcontainer: Promise<WebContainer>;
  private cachedResult: boolean | null = null;

  constructor(webcontainerPromise: Promise<WebContainer>) {
    this.webcontainer = webcontainerPromise;
  }

  /**
   * Check if Tailwind CSS is installed and configured
   */
  async isTailwindAvailable(): Promise<boolean> {
    // Return cached result if available
    if (this.cachedResult !== null) {
      return this.cachedResult;
    }

    try {
      const webcontainer = await this.webcontainer;
      
      // Check 1: Look for tailwindcss in package.json
      let hasTailwindDependency = false;
      try {
        const packageJson = await webcontainer.fs.readFile('/package.json', 'utf-8');
        const pkg = JSON.parse(packageJson);
        
        hasTailwindDependency = !!(
          pkg.dependencies?.tailwindcss ||
          pkg.devDependencies?.tailwindcss
        );
        
        console.log('[TailwindDetector] Tailwind in package.json:', hasTailwindDependency);
      } catch (error) {
        console.log('[TailwindDetector] No package.json found');
      }
      
      // Check 2: Look for tailwind.config.js or tailwind.config.ts
      let hasTailwindConfig = false;
      try {
        await webcontainer.fs.readFile('/tailwind.config.js', 'utf-8');
        hasTailwindConfig = true;
        console.log('[TailwindDetector] Found tailwind.config.js');
      } catch {
        try {
          await webcontainer.fs.readFile('/tailwind.config.ts', 'utf-8');
          hasTailwindConfig = true;
          console.log('[TailwindDetector] Found tailwind.config.ts');
        } catch {
          console.log('[TailwindDetector] No Tailwind config found');
        }
      }
      
      // Tailwind is available if BOTH dependency and config exist
      const isAvailable = hasTailwindDependency && hasTailwindConfig;
      
      console.log('[TailwindDetector] Tailwind available:', isAvailable);
      
      // Cache the result
      this.cachedResult = isAvailable;
      
      return isAvailable;
    } catch (error) {
      console.error('[TailwindDetector] Error detecting Tailwind:', error);
      return false;
    }
  }
  
  /**
   * Clear the cache (call this when files change)
   */
  clearCache() {
    this.cachedResult = null;
  }
}

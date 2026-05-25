/**
 * Screenshot Engine Service
 * Handles headless browser screenshot capture using Puppeteer
 */

import puppeteer, { Browser, Page } from 'puppeteer';
import type { ScreenshotEngine, CaptureOptions, PageMetadata } from './types';

export class PuppeteerScreenshotEngine implements ScreenshotEngine {
  private browser: Browser | null = null;
  private isInitialized = false;

  async warmupBrowser(): Promise<void> {
    if (this.browser && this.isInitialized) {
      return;
    }

    console.log('[ScreenshotEngine] Starting browser...');
    
    this.browser = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--single-process',
        '--disable-gpu'
      ]
    });

    this.isInitialized = true;
    console.log('[ScreenshotEngine] Browser started successfully');
  }

  async captureScreenshot(url: string, options: CaptureOptions): Promise<Buffer> {
    await this.warmupBrowser();
    
    if (!this.browser) {
      throw new Error('Browser not initialized');
    }

    let page: Page | null = null;
    
    try {
      console.log('[ScreenshotEngine] Creating new page for:', url);
      page = await this.browser.newPage();
      
      // Set viewport
      await page.setViewport({
        width: options.viewport.width,
        height: options.viewport.height,
        deviceScaleFactor: options.deviceScaleFactor || 1
      });

      // Set user agent to avoid bot detection
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
      // Navigate to URL with timeout
      console.log('[ScreenshotEngine] Navigating to URL...');
      await page.goto(url, {
        waitUntil: 'networkidle2',
        timeout: 30000
      });

      // Wait for specific selector if provided
      if (options.waitForSelector) {
        console.log('[ScreenshotEngine] Waiting for selector:', options.waitForSelector);
        await page.waitForSelector(options.waitForSelector, { timeout: 10000 });
      }

      // Wait for additional timeout if specified
      if (options.waitForTimeout) {
        console.log('[ScreenshotEngine] Waiting for timeout:', options.waitForTimeout);
        await page.waitForTimeout(options.waitForTimeout);
      }

      // Wait for page stability (additional time for dynamic content)
      await new Promise(resolve => setTimeout(resolve, 2000));

      console.log('[ScreenshotEngine] Taking screenshot...');
      const screenshot = await page.screenshot({
        type: 'png',
        fullPage: options.fullPage || false,
        clip: options.fullPage ? undefined : {
          x: 0,
          y: 0,
          width: options.viewport.width,
          height: options.viewport.height
        }
      });

      console.log('[ScreenshotEngine] Screenshot captured successfully');
      return Buffer.from(screenshot);

    } catch (error) {
      console.error('[ScreenshotEngine] Screenshot capture failed:', error);
      throw error;
    } finally {
      if (page) {
        await page.close();
      }
    }
  }

  async getPageMetadata(url: string): Promise<PageMetadata> {
    await this.warmupBrowser();
    
    if (!this.browser) {
      throw new Error('Browser not initialized');
    }

    let page: Page | null = null;
    const startTime = Date.now();
    
    try {
      page = await this.browser.newPage();
      
      // Track console errors
      let hasErrors = false;
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          hasErrors = true;
        }
      });

      await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
      
      const title = await page.title();
      const description = await page.$eval('meta[name="description"]', 
        (el) => el.getAttribute('content')
      ).catch(() => undefined);

      const loadTime = Date.now() - startTime;

      return {
        title,
        description,
        loadTime,
        hasErrors
      };

    } catch (error) {
      console.error('[ScreenshotEngine] Metadata extraction failed:', error);
      return {
        title: 'Unknown',
        loadTime: Date.now() - startTime,
        hasErrors: true
      };
    } finally {
      if (page) {
        await page.close();
      }
    }
  }

  async cleanup(): Promise<void> {
    if (this.browser) {
      console.log('[ScreenshotEngine] Closing browser...');
      await this.browser.close();
      this.browser = null;
      this.isInitialized = false;
    }
  }
}

/**
 * Enhanced Screenshot Engine with error handling and retry logic
 */
export class EnhancedScreenshotEngine extends PuppeteerScreenshotEngine {
  private maxRetries = 3;
  private retryDelay = 1000; // 1 second base delay

  async captureScreenshotWithRetry(url: string, options: CaptureOptions): Promise<Buffer> {
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        console.log(`[ScreenshotEngine] Attempt ${attempt}/${this.maxRetries} for ${url}`);
        
        const screenshot = await this.captureScreenshot(url, options);
        console.log(`[ScreenshotEngine] Success on attempt ${attempt}`);
        return screenshot;
        
      } catch (error) {
        lastError = error as Error;
        console.error(`[ScreenshotEngine] Attempt ${attempt} failed:`, error);
        
        if (attempt < this.maxRetries) {
          const delay = this.retryDelay * Math.pow(2, attempt - 1); // Exponential backoff
          console.log(`[ScreenshotEngine] Retrying in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    throw lastError || new Error('Screenshot capture failed after all retries');
  }

  async captureScreenshotWithFallback(
    url: string, 
    options: CaptureOptions,
    projectName?: string
  ): Promise<Buffer> {
    try {
      return await this.captureScreenshotWithRetry(url, options);
    } catch (error) {
      console.error('[ScreenshotEngine] All attempts failed, generating fallback:', error);
      
      // Import fallback generator dynamically to avoid circular dependencies
      const { FallbackThumbnailGenerator } = await import('./fallback-generator');
      
      // Determine error type
      let errorType: 'timeout' | 'network' | 'inaccessible' | 'unknown' = 'unknown';
      const errorMessage = error instanceof Error ? error.message.toLowerCase() : '';
      
      if (errorMessage.includes('timeout')) {
        errorType = 'timeout';
      } else if (errorMessage.includes('network') || errorMessage.includes('connection')) {
        errorType = 'network';
      } else if (errorMessage.includes('navigation') || errorMessage.includes('404')) {
        errorType = 'inaccessible';
      }
      
      return await FallbackThumbnailGenerator.generateFallback({
        width: options.viewport.width,
        height: options.viewport.height,
        projectName,
        errorType
      });
    }
  }
}
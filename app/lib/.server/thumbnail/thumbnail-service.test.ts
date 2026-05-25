/**
 * Basic tests for Thumbnail Service (without Puppeteer)
 */

import { describe, it, expect } from 'vitest';

describe('ThumbnailService Types', () => {
  it('should import types successfully', async () => {
    const types = await import('./types');
    
    expect(types.ERROR_CODES).toBeDefined();
    expect(types.ERROR_CODES.CAPTURE_FAILED).toBe('CAPTURE_FAILED');
    expect(types.ERROR_CODES.STORAGE_ERROR).toBe('STORAGE_ERROR');
    expect(types.ERROR_CODES.TIMEOUT).toBe('TIMEOUT');
  });
});

describe('FallbackThumbnailGenerator', () => {
  it('should generate fallback thumbnail', async () => {
    const { FallbackThumbnailGenerator } = await import('./fallback-generator');
    
    const buffer = await FallbackThumbnailGenerator.generateFallback({
      width: 400,
      height: 300,
      projectName: 'Test Project',
      errorType: 'timeout'
    });
    
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
  });
});
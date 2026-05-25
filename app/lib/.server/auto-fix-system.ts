/**
 * Automatic Error Detection and Fix System
 * Monitors terminal output, detects errors, and automatically fixes them
 */

import { generateText } from 'ai';
import { getOpenRouterModel } from './llm/model';
import { getAPIKey } from './llm/api-key';

export interface ErrorDetectionResult {
  hasError: boolean;
  errorType?: 'compile' | 'runtime' | 'syntax' | 'dependency' | 'unknown';
  errorMessage?: string;
  affectedFiles?: string[];
  suggestedFix?: string;
  confidence: number;
}

export interface AutoFixResult {
  success: boolean;
  attempts: number;
  fixes: Array<{
    attempt: number;
    error: string;
    fix: string;
    result: 'success' | 'failed' | 'partial';
  }>;
  finalError?: string;
}

/**
 * Detect errors from terminal output
 */
export function detectErrorInOutput(output: string): ErrorDetectionResult {
  const lowerOutput = output.toLowerCase();
  
  // Common error patterns
  const errorPatterns = [
    // Compilation errors
    { pattern: /error ts\d+:/i, type: 'compile' as const },
    { pattern: /compilation error/i, type: 'compile' as const },
    { pattern: /syntaxerror:/i, type: 'syntax' as const },
    { pattern: /parse error/i, type: 'syntax' as const },
    
    // Runtime errors
    { pattern: /uncaught \w+error:/i, type: 'runtime' as const },
    { pattern: /runtime error/i, type: 'runtime' as const },
    { pattern: /cannot find module/i, type: 'dependency' as const },
    { pattern: /module not found/i, type: 'dependency' as const },
    { pattern: /failed to resolve/i, type: 'dependency' as const },
    
    // Build errors
    { pattern: /build failed/i, type: 'compile' as const },
    { pattern: /failed to compile/i, type: 'compile' as const },
    { pattern: /error: /i, type: 'unknown' as const },
  ];
  
  // Check for error patterns
  for (const { pattern, type } of errorPatterns) {
    if (pattern.test(output)) {
      // Extract error message (first 500 chars after error keyword)
      const errorIndex = output.search(pattern);
      const errorMessage = output.substring(errorIndex, errorIndex + 500);
      
      // Extract affected files
      const fileMatches = output.match(/(?:at|in|from)\s+([^\s:]+\.(ts|tsx|js|jsx|vue|svelte))/gi);
      const affectedFiles = fileMatches 
        ? [...new Set(fileMatches.map(m => m.replace(/^(?:at|in|from)\s+/i, '')))]
        : [];
      
      return {
        hasError: true,
        errorType: type,
        errorMessage,
        affectedFiles,
        confidence: 0.9,
      };
    }
  }
  
  // Check for warning patterns that might indicate issues
  if (lowerOutput.includes('warning') && lowerOutput.includes('deprecated')) {
    return {
      hasError: false, // Warnings don't trigger auto-fix
      confidence: 0.5,
    };
  }
  
  return {
    hasError: false,
    confidence: 1.0,
  };
}

/**
 * Use AI to analyze error and suggest fix
 */
export async function analyzeErrorWithAI(
  errorOutput: string,
  fileContents: Record<string, string>,
  env: Env
): Promise<{ fix: string; explanation: string }> {
  console.log('[AUTO-FIX] 🤖 Analyzing error with AI...');
  
  const model = getOpenRouterModel(
    getAPIKey(env),
    env.OPENROUTER_MODEL || 'anthropic/claude-3.5-sonnet'
  );
  
  const filesContext = Object.entries(fileContents)
    .map(([path, content]) => `File: ${path}\n\`\`\`\n${content}\n\`\`\``)
    .join('\n\n');
  
  const prompt = `You are an expert debugging assistant. Analyze this error and provide a fix.

ERROR OUTPUT:
\`\`\`
${errorOutput}
\`\`\`

CURRENT FILES:
${filesContext}

Analyze the error and provide:
1. Root cause of the error
2. Exact fix needed (code changes)
3. Which files to modify

Respond in JSON format:
{
  "rootCause": "brief explanation",
  "fix": "detailed fix instructions with code",
  "filesToModify": ["file1.tsx", "file2.ts"],
  "explanation": "why this fix works"
}

CRITICAL: Be specific about exact code changes. Include full code blocks for modified files.

Respond ONLY with valid JSON, no other text.`;

  try {
    const result = await generateText({
      model,
      prompt,
      maxTokens: 2000,
      temperature: 0.1,
    });
    
    const text = result.text.trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    
    if (!jsonMatch) {
      throw new Error('Failed to parse AI response');
    }
    
    const analysis = JSON.parse(jsonMatch[0]);
    
    console.log('[AUTO-FIX] ✅ AI analysis complete');
    console.log('[AUTO-FIX] 🔍 Root cause:', analysis.rootCause);
    console.log('[AUTO-FIX] 📝 Files to modify:', analysis.filesToModify);
    
    return {
      fix: analysis.fix,
      explanation: analysis.explanation,
    };
  } catch (error) {
    console.error('[AUTO-FIX] ❌ AI analysis failed:', error);
    throw error;
  }
}

/**
 * Auto-fix loop: Detect error → Fix → Verify → Repeat
 */
export async function autoFixLoop(
  terminalOutput: string,
  getFileContents: () => Promise<Record<string, string>>,
  applyFix: (fix: string) => Promise<void>,
  runCommand: (cmd: string) => Promise<string>,
  env: Env,
  maxAttempts: number = 3
): Promise<AutoFixResult> {
  console.log('[AUTO-FIX] 🔄 Starting auto-fix loop (max attempts:', maxAttempts, ')');
  
  const fixes: AutoFixResult['fixes'] = [];
  let currentOutput = terminalOutput;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    console.log(`[AUTO-FIX] 🔍 Attempt ${attempt}/${maxAttempts}`);
    
    // Detect error
    const detection = detectErrorInOutput(currentOutput);
    
    if (!detection.hasError) {
      console.log('[AUTO-FIX] ✅ No errors detected - success!');
      return {
        success: true,
        attempts: attempt - 1,
        fixes,
      };
    }
    
    console.log('[AUTO-FIX] ❌ Error detected:', detection.errorType);
    console.log('[AUTO-FIX] 📄 Error message:', detection.errorMessage?.substring(0, 200));
    
    // Get current file contents
    const fileContents = await getFileContents();
    
    // Analyze error with AI
    try {
      const { fix, explanation } = await analyzeErrorWithAI(
        detection.errorMessage || currentOutput,
        fileContents,
        env
      );
      
      console.log('[AUTO-FIX] 🔧 Applying fix...');
      console.log('[AUTO-FIX] 💡 Explanation:', explanation);
      
      // Apply fix
      await applyFix(fix);
      
      // Run command again to verify
      console.log('[AUTO-FIX] ▶️ Running command to verify fix...');
      currentOutput = await runCommand('npm run build');
      
      // Check if fix worked
      const verifyDetection = detectErrorInOutput(currentOutput);
      
      fixes.push({
        attempt,
        error: detection.errorMessage || 'Unknown error',
        fix: explanation,
        result: verifyDetection.hasError ? 'failed' : 'success',
      });
      
      if (!verifyDetection.hasError) {
        console.log('[AUTO-FIX] ✅ Fix successful!');
        return {
          success: true,
          attempts: attempt,
          fixes,
        };
      }
      
      console.log('[AUTO-FIX] ⚠️ Fix applied but error persists, trying again...');
    } catch (error) {
      console.error('[AUTO-FIX] ❌ Fix attempt failed:', error);
      fixes.push({
        attempt,
        error: detection.errorMessage || 'Unknown error',
        fix: 'Failed to generate fix',
        result: 'failed',
      });
    }
  }
  
  console.log('[AUTO-FIX] ❌ Max attempts reached, giving up');
  
  return {
    success: false,
    attempts: maxAttempts,
    fixes,
    finalError: detectErrorInOutput(currentOutput).errorMessage,
  };
}

/**
 * Monitor terminal output and trigger auto-fix when errors detected
 */
export class AutoFixMonitor {
  private errorBuffer: string = '';
  private isFixing: boolean = false;
  private onErrorDetected?: (error: ErrorDetectionResult) => void;
  
  constructor(onErrorDetected?: (error: ErrorDetectionResult) => void) {
    this.onErrorDetected = onErrorDetected;
  }
  
  /**
   * Process new terminal output
   */
  processOutput(output: string): ErrorDetectionResult | null {
    this.errorBuffer += output;
    
    // Keep only last 5000 chars to avoid memory issues
    if (this.errorBuffer.length > 5000) {
      this.errorBuffer = this.errorBuffer.slice(-5000);
    }
    
    // Detect errors
    const detection = detectErrorInOutput(this.errorBuffer);
    
    if (detection.hasError && !this.isFixing) {
      console.log('[AUTO-FIX-MONITOR] 🚨 Error detected in terminal output');
      this.onErrorDetected?.(detection);
      return detection;
    }
    
    return null;
  }
  
  /**
   * Mark that fixing is in progress
   */
  startFixing() {
    this.isFixing = true;
  }
  
  /**
   * Mark that fixing is complete
   */
  stopFixing() {
    this.isFixing = false;
    this.errorBuffer = ''; // Clear buffer after fix
  }
  
  /**
   * Clear error buffer
   */
  clear() {
    this.errorBuffer = '';
  }
}

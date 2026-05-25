/**
 * Retry Engine (Server-Only) - Orchestrates the auto-fix loop
 * Detects errors → Asks AI to fix → Applies fix → Retries
 */

import { generateText } from 'ai';
import { getOpenRouterModel } from '../llm/model';
import { getAPIKey } from '../llm/api-key';
import { parseTerminalErrors, formatErrorsForAI } from '~/lib/autoDebugger/errorParser';
import type { AutoDebugResult, DebugSession, StructuredError } from '~/lib/autoDebugger/types';
import type { WebContainer } from '@webcontainer/api';

const MAX_RETRIES = 3;

export interface RetryEngineConfig {
  maxRetries?: number;
  webcontainer: WebContainer;
  env: Env;
  onProgress?: (session: DebugSession) => void;
}

/**
 * Main retry engine - runs the auto-fix loop
 */
export async function runAutoDebugLoop(
  command: string,
  initialOutput: string,
  config: RetryEngineConfig
): Promise<AutoDebugResult> {
  const maxRetries = config.maxRetries || MAX_RETRIES;
  const sessions: DebugSession[] = [];
  
  console.log('[AUTO-FIX] 🔄 Starting auto-fix loop (max retries:', maxRetries, ')');
  
  let currentOutput = initialOutput;
  let attempt = 0;
  
  while (attempt < maxRetries) {
    attempt++;
    const sessionStart = Date.now();
    
    console.log(`[AUTO-FIX] 🔍 Attempt ${attempt}/${maxRetries}`);
    
    // Parse errors from output
    const errors = parseTerminalErrors(currentOutput);
    
    if (errors.length === 0) {
      console.log('[AUTO-FIX] ✅ No errors detected - success!');
      return {
        success: true,
        attempts: attempt,
        sessions,
        finalOutput: currentOutput,
      };
    }
    
    console.log(`[AUTO-FIX] Found ${errors.length} error(s)`);
    
    // Get code snippets for errors
    const errorsWithSnippets = await addCodeSnippets(errors, config.webcontainer);
    
    // Ask AI to fix the errors
    const fixedFiles = await askAIToFix(errorsWithSnippets, config.env);
    
    if (!fixedFiles || Object.keys(fixedFiles).length === 0) {
      console.log('[AUTO-FIX] ❌ AI could not generate fixes');
      
      const session: DebugSession = {
        attempt,
        errors: errorsWithSnippets,
        fixApplied: false,
        success: false,
        duration: Date.now() - sessionStart,
        output: currentOutput,
      };
      
      sessions.push(session);
      config.onProgress?.(session);
      
      break;
    }
    
    console.log(`[AUTO-FIX] 📝 Applying fixes to ${Object.keys(fixedFiles).length} file(s)`);
    
    // Apply fixes
    await applyFixes(fixedFiles, config.webcontainer);
    
    // Re-run command to check if fixed
    console.log(`[AUTO-FIX] 🔄 Re-running command: ${command}`);
    const result = await runCommand(command, config.webcontainer);
    currentOutput = result.output;
    
    const session: DebugSession = {
      attempt,
      errors: errorsWithSnippets,
      fixApplied: true,
      appliedFiles: Object.keys(fixedFiles),
      success: result.exitCode === 0,
      duration: Date.now() - sessionStart,
      output: currentOutput,
    };
    
    sessions.push(session);
    config.onProgress?.(session);
    
    if (result.exitCode === 0) {
      console.log('[AUTO-FIX] ✅ Fixed successfully!');
      return {
        success: true,
        attempts: attempt,
        sessions,
        finalOutput: currentOutput,
      };
    }
    
    console.log(`[AUTO-FIX] ⚠️ Still has errors, retrying...`);
  }
  
  console.log('[AUTO-FIX] ❌ Max retries reached, giving up');
  
  return {
    success: false,
    attempts: maxRetries,
    sessions,
    finalOutput: currentOutput,
  };
}

/**
 * Add code snippets to errors
 */
async function addCodeSnippets(
  errors: StructuredError[],
  webcontainer: WebContainer
): Promise<StructuredError[]> {
  const errorsWithSnippets = await Promise.all(
    errors.map(async (error) => {
      if (!error.file || !error.line) {
        return error;
      }
      
      try {
        const content = await webcontainer.fs.readFile(error.file, 'utf-8');
        const lines = content.split('\n');
        const start = Math.max(0, error.line - 3);
        const end = Math.min(lines.length, error.line + 3);
        
        const snippet = lines
          .slice(start, end)
          .map((l, i) => {
            const lineNum = start + i + 1;
            const marker = lineNum === error.line ? '→ ' : '  ';
            return `${marker}${lineNum}: ${l}`;
          })
          .join('\n');
        
        return { ...error, codeSnippet: snippet };
      } catch (e) {
        return error;
      }
    })
  );
  
  return errorsWithSnippets;
}

/**
 * Ask AI to fix the errors
 */
async function askAIToFix(
  errors: StructuredError[],
  env: Env
): Promise<Record<string, string> | null> {
  try {
    const model = getOpenRouterModel(env);
    const apiKey = getAPIKey(env);
    
    const prompt = `You are an expert code fixer. Fix the following errors:

${formatErrorsForAI(errors)}

Return ONLY a JSON object with file paths as keys and fixed file content as values.
Format: { "path/to/file.js": "fixed content here" }

Rules:
- Fix ALL errors listed above
- Return complete file content (not just the changed lines)
- Preserve existing code structure and formatting
- Only fix what's broken, don't refactor
- Return valid JSON only, no markdown, no explanations`;

    const response = await generateText({
      model,
      apiKey,
      prompt,
      temperature: 0.1,
    });
    
    // Extract JSON from response
    const jsonMatch = response.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error('[AUTO-FIX] No JSON found in AI response');
      return null;
    }
    
    const fixes = JSON.parse(jsonMatch[0]);
    return fixes;
  } catch (error) {
    console.error('[AUTO-FIX] Error asking AI for fixes:', error);
    return null;
  }
}

/**
 * Apply fixes to files
 */
async function applyFixes(
  fixes: Record<string, string>,
  webcontainer: WebContainer
): Promise<void> {
  for (const [filePath, content] of Object.entries(fixes)) {
    try {
      await webcontainer.fs.writeFile(filePath, content);
      console.log(`[AUTO-FIX] ✓ Fixed ${filePath}`);
    } catch (error) {
      console.error(`[AUTO-FIX] ✗ Failed to write ${filePath}:`, error);
    }
  }
}

/**
 * Run command in WebContainer
 */
async function runCommand(
  command: string,
  webcontainer: WebContainer
): Promise<{ output: string; exitCode: number }> {
  const process = await webcontainer.spawn('jsh', ['-c', command]);
  
  const outputBuffer: string[] = [];
  
  process.output.pipeTo(
    new WritableStream({
      write(data) {
        outputBuffer.push(data);
      },
    })
  );
  
  const exitCode = await process.exit;
  
  return {
    output: outputBuffer.join(''),
    exitCode,
  };
}

/**
 * Check if output has errors
 */
export function hasErrors(output: string): boolean {
  const errorKeywords = [
    'error ts',
    'error:',
    'syntaxerror',
    'typeerror',
    'referenceerror',
    'cannot find module',
    'failed to compile',
    'build failed',
  ];
  
  const lowerOutput = output.toLowerCase();
  return errorKeywords.some(keyword => lowerOutput.includes(keyword));
}

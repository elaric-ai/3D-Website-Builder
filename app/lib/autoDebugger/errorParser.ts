/**
 * Error Parser - Extracts structured errors from terminal output
 * Works with WebContainer terminal output
 */

import type { StructuredError, ErrorType } from './types';

/**
 * Parse terminal output and extract structured errors
 */
export function parseTerminalErrors(output: string): StructuredError[] {
  const errors: StructuredError[] = [];
  
  // Strip ANSI color codes first (they break regex matching)
  const cleanOutput = output.replace(/\x1b\[[0-9;]*m/g, '').replace(/\[\d+m/g, '');
  
  // Parse build errors FIRST (before runtime, since they may contain "Error:" keyword)
  errors.push(...parseBuildErrors(cleanOutput));
  
  // Parse Vite errors (import/transform errors)
  errors.push(...parseViteErrors(cleanOutput));
  
  // Parse dependency errors
  errors.push(...parseDependencyErrors(cleanOutput));
  
  // Parse TypeScript errors
  errors.push(...parseTypeScriptErrors(cleanOutput));
  
  // Parse ESLint errors
  errors.push(...parseESLintErrors(cleanOutput));
  
  // Parse runtime errors LAST (most generic patterns)
  errors.push(...parseRuntimeErrors(cleanOutput));
  
  return errors;
}

/**
 * Parse TypeScript compiler errors
 * Format: src/App.tsx(10,5): error TS2304: Cannot find name 'foo'.
 */
function parseTypeScriptErrors(output: string): StructuredError[] {
  const errors: StructuredError[] = [];
  const tsErrorRegex = /([^\s:]+)\((\d+),(\d+)\):\s+(error|warning)\s+TS(\d+):\s+(.+)/g;
  
  let match;
  while ((match = tsErrorRegex.exec(output)) !== null) {
    const [, file, line, column, severity, code, message] = match;
    
    errors.push({
      errorType: 'type',
      file: file.trim(),
      line: parseInt(line),
      column: parseInt(column),
      message: `TS${code}: ${message.trim()}`,
      severity: severity as 'error' | 'warning',
      fixable: isTypeScriptErrorFixable(parseInt(code)),
    });
  }
  
  return errors;
}

/**
 * Parse ESLint errors
 * Format: /path/to/file.ts:10:5: error message (rule-name)
 */
function parseESLintErrors(output: string): StructuredError[] {
  const errors: StructuredError[] = [];
  const eslintRegex = /([^\s:]+):(\d+):(\d+):\s+(error|warning)\s+(.+?)\s+\(([^)]+)\)/g;
  
  let match;
  while ((match = eslintRegex.exec(output)) !== null) {
    const [, file, line, column, severity, message, rule] = match;
    
    errors.push({
      errorType: 'lint',
      file: file.trim(),
      line: parseInt(line),
      column: parseInt(column),
      message: `${message.trim()} (${rule})`,
      severity: severity as 'error' | 'warning',
      fixable: isESLintRuleFixable(rule),
    });
  }
  
  return errors;
}

/**
 * Parse runtime errors (JavaScript/React errors)
 */
function parseRuntimeErrors(output: string): StructuredError[] {
  const errors: StructuredError[] = [];
  
  // Skip if this is a build/plugin error (will be handled by parseBuildErrors)
  if (output.includes('[plugin:')) {
    return errors;
  }
  
  // Pattern 1: Uncaught Error
  const uncaughtRegex = /Uncaught\s+(\w+Error):\s+(.+?)(?:\n|$)/g;
  let match;
  
  while ((match = uncaughtRegex.exec(output)) !== null) {
    const [, errorName, message] = match;
    
    // Try to extract file and line from stack trace
    const stackMatch = output.match(/at\s+(?:.*?\s+)?\(?([^:]+):(\d+):(\d+)\)?/);
    
    errors.push({
      errorType: 'runtime',
      file: stackMatch ? stackMatch[1] : undefined,
      line: stackMatch ? parseInt(stackMatch[2]) : undefined,
      column: stackMatch ? parseInt(stackMatch[3]) : undefined,
      message: `${errorName}: ${message}`,
      stackTrace: extractStackTrace(output),
      severity: 'error',
      fixable: false,
    });
  }
  
  // Pattern 2: React errors
  const reactErrorRegex = /Error:\s+(.+?)(?:\n\s+at\s+(.+?):(\d+):(\d+))?/g;
  
  while ((match = reactErrorRegex.exec(output)) !== null) {
    const [, message, file, line, column] = match;
    
    if (!message.includes('Uncaught')) { // Avoid duplicates
      errors.push({
        errorType: 'runtime',
        file: file?.trim(),
        line: line ? parseInt(line) : undefined,
        column: column ? parseInt(column) : undefined,
        message: message.trim(),
        severity: 'error',
        fixable: false,
      });
    }
  }
  
  return errors;
}

/**
 * Parse build/compilation errors
 */
function parseBuildErrors(output: string): StructuredError[] {
  const errors: StructuredError[] = [];
  
  // Pattern 1: Babel/Vite syntax errors
  // Example: [plugin:vite:react-babel] /home/project/src/App.jsx: Unexpected token, expected "," (22:0)
  const babelErrorRegex = /\[plugin:[^\]]+\]\s+([^:]+\.(?:jsx?|tsx?)):\s+(.+?)\s+\((\d+):(\d+)\)/g;
  let match;
  
  while ((match = babelErrorRegex.exec(output)) !== null) {
    const [, file, message, line, column] = match;
    
    errors.push({
      errorType: 'build',
      file: file.trim().replace('/home/project/', ''),
      line: parseInt(line),
      column: parseInt(column),
      message: `Syntax Error: ${message.trim()}`,
      severity: 'error',
      fixable: false,
    });
  }
  
  // Pattern 2: Alternative Babel format (multiline)
  // Example: [plugin:vite:react-babel] /home/project/src/App.jsx: Unexpected token
  const babelSimpleRegex = /\[plugin:[^\]]+\]\s+([^:]+\.(?:jsx?|tsx?)):\s+(.+?)(?:\n|$)/g;
  
  while ((match = babelSimpleRegex.exec(output)) !== null) {
    const [, file, message] = match;
    
    // Skip if already matched by the more specific pattern
    if (errors.some(e => e.file === file.trim().replace('/home/project/', ''))) {
      continue;
    }
    
    // Try to extract line number from context
    const lineMatch = output.match(new RegExp(`${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:(\\d+):(\\d+)`));
    
    errors.push({
      errorType: 'build',
      file: file.trim().replace('/home/project/', ''),
      line: lineMatch ? parseInt(lineMatch[1]) : undefined,
      column: lineMatch ? parseInt(lineMatch[2]) : undefined,
      message: `Syntax Error: ${message.trim()}`,
      severity: 'error',
      fixable: false,
    });
  }
  
  // Pattern 3: Vite build errors
  const viteBuildRegex = /\[vite\]\s+(.+?)\s+failed/gi;
  
  while ((match = viteBuildRegex.exec(output)) !== null) {
    errors.push({
      errorType: 'build',
      message: match[1].trim(),
      severity: 'error',
      fixable: false,
    });
  }
  
  // Pattern 4: Generic build failed
  if (/build failed|compilation failed/i.test(output)) {
    const errorMatch = output.match(/error[:\s]+(.+?)(?:\n|$)/i);
    if (errorMatch && errors.length === 0) { // Only add if no specific errors found
      errors.push({
        errorType: 'build',
        message: errorMatch[1].trim(),
        severity: 'error',
        fixable: false,
      });
    }
  }
  
  return errors;
}

/**
 * Parse dependency/module errors
 */
function parseDependencyErrors(output: string): StructuredError[] {
  const errors: StructuredError[] = [];
  
  // Module not found
  const moduleRegex = /Cannot find module ['"]([^'"]+)['"]/g;
  let match;
  
  while ((match = moduleRegex.exec(output)) !== null) {
    errors.push({
      errorType: 'dependency',
      message: `Cannot find module '${match[1]}'`,
      severity: 'error',
      fixable: true, // Can be fixed by installing package
    });
  }
  
  // Failed to resolve import
  const importRegex = /Failed to resolve import ['"]([^'"]+)['"]/g;
  
  while ((match = importRegex.exec(output)) !== null) {
    errors.push({
      errorType: 'dependency',
      message: `Failed to resolve import '${match[1]}'`,
      severity: 'error',
      fixable: true,
    });
  }
  
  return errors;
}

/**
 * Extract stack trace from error output
 */
function extractStackTrace(output: string): string {
  const lines = output.split('\n');
  const stackLines: string[] = [];
  let inStack = false;
  
  for (const line of lines) {
    if (line.trim().startsWith('at ')) {
      inStack = true;
      stackLines.push(line.trim());
    } else if (inStack && !line.trim().startsWith('at ')) {
      break;
    }
  }
  
  return stackLines.join('\n');
}

/**
 * Check if TypeScript error is auto-fixable
 */
function isTypeScriptErrorFixable(code: number): boolean {
  const fixableCodes = [
    2304, // Cannot find name
    2305, // Module has no exported member
    2307, // Cannot find module
    2339, // Property does not exist
    2345, // Argument of type X is not assignable to parameter of type Y
    2551, // Property does not exist (typo)
    2552, // Cannot find name (typo)
    2554, // Expected X arguments, but got Y
    2741, // Property is missing in type
    7006, // Parameter implicitly has 'any' type
  ];
  
  return fixableCodes.includes(code);
}

/**
 * Check if ESLint rule is auto-fixable
 */
function isESLintRuleFixable(rule: string): boolean {
  const fixableRules = [
    'no-unused-vars',
    'no-undef',
    'semi',
    'quotes',
    'indent',
    'comma-dangle',
    'eol-last',
    'no-trailing-spaces',
    'prefer-const',
    'no-var',
  ];
  
  return fixableRules.some(r => rule.includes(r));
}

/**
 * Extract code snippet from file around error line
 */
export async function extractCodeSnippet(
  file: string,
  line: number,
  getFileContent: (path: string) => Promise<string | null>
): Promise<string> {
  try {
    const content = await getFileContent(file);
    if (!content) return '';
    
    const lines = content.split('\n');
    const start = Math.max(0, line - 3);
    const end = Math.min(lines.length, line + 3);
    
    return lines
      .slice(start, end)
      .map((l, i) => {
        const lineNum = start + i + 1;
        const marker = lineNum === line ? '→ ' : '  ';
        return `${marker}${lineNum}: ${l}`;
      })
      .join('\n');
  } catch (error) {
    return '';
  }
}

/**
 * Format errors for AI consumption
 */
export function formatErrorsForAI(errors: StructuredError[]): string {
  if (errors.length === 0) return 'No errors detected.';
  
  return errors
    .map((err, i) => {
      const location = err.file 
        ? `${err.file}${err.line ? `:${err.line}` : ''}${err.column ? `:${err.column}` : ''}`
        : 'unknown location';
      
      return `
Error ${i + 1}:
  Type: ${err.errorType}
  Location: ${location}
  Message: ${err.message}
  Severity: ${err.severity}
  Fixable: ${err.fixable ? 'Yes' : 'No'}
  ${err.codeSnippet ? `\nCode:\n${err.codeSnippet}` : ''}
  ${err.stackTrace ? `\nStack:\n${err.stackTrace}` : ''}
`.trim();
    })
    .join('\n\n---\n\n');
}


/**
 * Parse Vite-specific errors
 * Format: [vite] Pre-transform error: Failed to resolve import "./file.js" from "src/App.jsx"
 */
function parseViteErrors(output: string): StructuredError[] {
  const errors: StructuredError[] = [];
  
  // Pattern 1: Failed to resolve import
  // Example: Failed to resolve import "./non-existent-module.js" from "src/App.jsx". Does the file exist?
  const resolveRegex = /Failed to resolve import ["']([^"']+)["'] from ["']([^"']+)["']/g;
  let match;
  
  while ((match = resolveRegex.exec(output)) !== null) {
    const [, importPath, fromFile] = match;
    
    // Try to extract line number from context
    const lineMatch = output.match(new RegExp(`${fromFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:(\\d+):(\\d+)`));
    
    errors.push({
      errorType: 'dependency',
      file: fromFile,
      line: lineMatch ? parseInt(lineMatch[1]) : undefined,
      column: lineMatch ? parseInt(lineMatch[2]) : undefined,
      message: `Failed to resolve import '${importPath}'`,
      severity: 'error',
      fixable: true,
    });
  }
  
  // Pattern 2: Pre-transform error
  // Example: [vite] Pre-transform error: Server-only module referenced by client
  const preTransformRegex = /\[vite\] Pre-transform error:\s+(.+?)(?:\n|$)/gi;
  
  while ((match = preTransformRegex.exec(output)) !== null) {
    const [, message] = match;
    
    errors.push({
      errorType: 'build',
      message: `Vite: ${message.trim()}`,
      severity: 'error',
      fixable: false,
    });
  }
  
  // Pattern 3: Internal server error with Babel syntax errors
  // Example: [vite] Internal server error: /home/project/src/App.jsx: Unexpected token, expected "," (22:0)
  const internalBabelRegex = /\[vite\] Internal server error:\s+([^:]+\.(?:jsx?|tsx?)):\s+(.+?)\s+\((\d+):(\d+)\)/gi;
  
  while ((match = internalBabelRegex.exec(output)) !== null) {
    const [, file, message, line, column] = match;
    
    errors.push({
      errorType: 'build',
      file: file.trim().replace('/home/project/', ''),
      line: parseInt(line),
      column: parseInt(column),
      message: `Syntax Error: ${message.trim()}`,
      severity: 'error',
      fixable: false,
    });
  }
  
  // Pattern 4: Internal server error (generic)
  // Example: [vite] Internal server error: Cannot find module
  const internalErrorRegex = /\[vite\] Internal server error:\s+(.+?)(?:\n|$)/gi;
  
  while ((match = internalErrorRegex.exec(output)) !== null) {
    const [, message] = match;
    
    // Skip if already matched by more specific pattern
    if (errors.some(e => message.includes(e.message))) {
      continue;
    }
    
    errors.push({
      errorType: 'build',
      message: `Vite Internal Error: ${message.trim()}`,
      severity: 'error',
      fixable: false,
    });
  }
  
  return errors;
}

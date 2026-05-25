/**
 * Auto Debugger Utils - Safe utility functions (no server dependencies)
 * These can be used on both client and server
 */

/**
 * Quick check if auto-debug should be triggered
 */
export function shouldTriggerAutoDebug(output: string): boolean {
  // Don't trigger for warnings only
  if (!output.toLowerCase().includes('error')) {
    return false;
  }
  
  // Don't trigger for npm install output
  if (output.includes('npm install') || output.includes('npm i ')) {
    return false;
  }
  
  // Don't trigger for dev server startup messages
  if (output.includes('Local:') && output.includes('http://localhost')) {
    return false;
  }
  
  // Trigger if we see actual error keywords
  const errorKeywords = [
    'error ts',
    'error:',
    'syntaxerror',
    'typeerror',
    'referenceerror',
    'cannot find module',
    'failed to compile',
    'build failed',
    'failed to resolve',        // Vite import errors
    'pre-transform error',      // Vite transform errors
    'internal server error',    // Vite server errors
    'uncaught',                 // Runtime errors
    '[plugin:',                 // Vite plugin errors (Babel, etc.)
    'unexpected token',         // Syntax errors
  ];
  
  const lowerOutput = output.toLowerCase();
  return errorKeywords.some(keyword => lowerOutput.includes(keyword));
}

/**
 * Check if output has errors
 */
export function hasErrors(output: string): boolean {
  return shouldTriggerAutoDebug(output);
}

/**
 * Get error summary from output
 */
export function getErrorSummary(output: string): string {
  const errorCount = (output.match(/error/gi) || []).length;
  const warningCount = (output.match(/warning/gi) || []).length;
  
  const errorTypes = new Set<string>();
  
  if (output.includes('TS')) errorTypes.add('type');
  if (output.includes('ESLint') || output.includes('eslint')) errorTypes.add('lint');
  if (output.includes('Error:') || output.includes('error:')) errorTypes.add('runtime');
  if (output.includes('build') || output.includes('compilation')) errorTypes.add('build');
  if (output.includes('Cannot find module') || output.includes('Failed to resolve')) errorTypes.add('dependency');
  
  const typeStr = errorTypes.size > 0 ? ` (${Array.from(errorTypes).join(', ')})` : '';
  
  return `❌ ${errorCount} error(s), ${warningCount} warning(s)${typeStr}`;
}

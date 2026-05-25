/**
 * Auto Debugger - Main Entry Point
 * Exports all public APIs for the auto-debug system
 */

// Safe exports (no server dependencies)
export { parseTerminalErrors, formatErrorsForAI, extractCodeSnippet } from './errorParser';
export { 
  startDevServerMonitoring, 
  stopDevServerMonitoring, 
  addOutputToBuffer,
  isMonitoring,
  resetMonitor 
} from './devServerMonitor';
export { shouldTriggerAutoDebug, hasErrors, getErrorSummary } from './utils';

// Type exports (always safe)
export type {
  ErrorType,
  StructuredError,
  LintResult,
  TypeCheckResult,
  RuntimeErrorResult,
  DebugSession,
  AutoDebugResult,
} from './types';


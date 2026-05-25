/**
 * Type definitions for Auto Debugger System
 */

export type ErrorType = 'lint' | 'type' | 'runtime' | 'build' | 'dependency';

export interface StructuredError {
  errorType: ErrorType;
  file?: string;
  line?: number;
  column?: number;
  message: string;
  stackTrace?: string;
  codeSnippet?: string;
  severity: 'error' | 'warning';
  fixable: boolean;
}

export interface LintResult {
  success: boolean;
  errors: StructuredError[];
  warnings: StructuredError[];
  fixableCount: number;
  totalIssues: number;
}

export interface TypeCheckResult {
  success: boolean;
  errors: StructuredError[];
  diagnosticCount: number;
}

export interface RuntimeErrorResult {
  success: boolean;
  error?: StructuredError;
  exitCode?: number;
  signal?: string;
}

export interface DebugSession {
  attempt: number;
  errors: StructuredError[];
  fixApplied: string;
  result: 'success' | 'failed' | 'partial';
  duration: number;
}

export interface AutoDebugResult {
  success: boolean;
  totalAttempts: number;
  sessions: DebugSession[];
  finalErrors?: StructuredError[];
  message: string;
}

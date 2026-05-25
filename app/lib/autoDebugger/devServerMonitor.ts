/**
 * Dev Server Monitor - Monitors live dev server output for hot reload errors
 * This catches errors that happen when files are modified but no command is run
 */

import type { WebContainer } from '@webcontainer/api';
import { addErrorSession } from '~/lib/stores/errors';
import { shouldTriggerAutoDebug, parseTerminalErrors, getErrorSummary } from './index';
import { createScopedLogger } from '~/utils/logger';

const logger = createScopedLogger('DevServerMonitor');

interface MonitorState {
  isMonitoring: boolean;
  outputBuffer: string[];
  lastErrorCheck: number;
  errorCheckInterval: number; // ms
}

const state: MonitorState = {
  isMonitoring: false,
  outputBuffer: [],
  lastErrorCheck: Date.now(),
  errorCheckInterval: 2000, // Check every 2 seconds
};

/**
 * Start monitoring dev server output for hot reload errors
 * Call this after the dev server starts
 */
export function startDevServerMonitoring(webcontainer: WebContainer) {
  if (state.isMonitoring) {
    logger.debug('Dev server monitoring already active');
    return;
  }

  state.isMonitoring = true;
  logger.info('🔍 Started monitoring dev server for hot reload errors');

  // Monitor WebContainer output
  monitorWebContainerOutput(webcontainer);
}

/**
 * Stop monitoring dev server output
 */
export function stopDevServerMonitoring() {
  state.isMonitoring = false;
  state.outputBuffer = [];
  logger.info('⏹️ Stopped dev server monitoring');
}

/**
 * Monitor WebContainer output for errors
 */
function monitorWebContainerOutput(webcontainer: WebContainer) {
  // Set up periodic error checking
  const checkInterval = setInterval(() => {
    if (!state.isMonitoring) {
      clearInterval(checkInterval);
      return;
    }

    checkForErrors();
  }, state.errorCheckInterval);
}

/**
 * Check buffered output for errors
 */
function checkForErrors() {
  if (state.outputBuffer.length === 0) {
    return;
  }

  const recentOutput = state.outputBuffer.join('');
  
  // Debug logging
  logger.debug(`[CHECK] Buffer size: ${state.outputBuffer.length} lines, ${recentOutput.length} chars`);
  
  // Only check if we have error indicators
  if (!shouldTriggerAutoDebug(recentOutput)) {
    logger.debug('[CHECK] No error indicators found, clearing buffer');
    state.outputBuffer = []; // Clear buffer
    return;
  }
  
  logger.debug('[CHECK] Error indicators found! Parsing...');

  // Parse errors
  const errors = parseTerminalErrors(recentOutput);
  
  if (errors.length === 0) {
    logger.debug('[CHECK] No structured errors parsed, clearing buffer');
    state.outputBuffer = []; // Clear buffer
    return;
  }

  const summary = getErrorSummary(recentOutput);
  
  logger.info('🚨 Hot Reload Error Detected');
  logger.info(`📊 ${summary}`);
  
  // Add to error store
  addErrorSession({
    command: 'Hot Reload (Dev Server)',
    errors,
    exitCode: 1,
  });
  
  // Log detected errors
  errors.forEach((err, i) => {
    const location = err.file ? `${err.file}:${err.line || '?'}` : 'unknown';
    logger.info(`   ${i + 1}. [${err.errorType}] ${location} - ${err.message.substring(0, 100)}`);
  });
  
  logger.info('💡 Click the bug icon 🐛 in chat input to view all errors');
  
  // Clear buffer after processing
  state.outputBuffer = [];
  state.lastErrorCheck = Date.now();
}

/**
 * Add output to buffer for monitoring
 * Call this from WebContainer output stream
 */
export function addOutputToBuffer(output: string) {
  if (!state.isMonitoring) {
    return;
  }

  state.outputBuffer.push(output);
  
  // Debug: Log when we receive output
  if (output.toLowerCase().includes('error') || output.toLowerCase().includes('failed') || output.toLowerCase().includes('[plugin:')) {
    logger.debug(`[BUFFER] Added error-like output (${output.length} chars): ${output.substring(0, 100)}`);
    
    // INSTANT CHECK: If we see error keywords, check immediately (don't wait 2 seconds)
    if (shouldTriggerAutoDebug(output)) {
      logger.debug('[INSTANT] Error keywords detected, checking immediately!');
      // Small delay to allow multi-line errors to complete
      setTimeout(() => checkForErrors(), 100);
    }
  }
  
  // Keep buffer size manageable (last 100 lines)
  if (state.outputBuffer.length > 100) {
    state.outputBuffer = state.outputBuffer.slice(-100);
  }
}

/**
 * Check if monitoring is active
 */
export function isMonitoring(): boolean {
  return state.isMonitoring;
}

/**
 * Reset monitor state
 */
export function resetMonitor() {
  state.outputBuffer = [];
  state.lastErrorCheck = Date.now();
}

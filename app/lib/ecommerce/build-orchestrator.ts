/**
 * Build Orchestrator for Ecommerce Setup
 * Handles npm install, npm run dev, and monitoring
 * Cloudflare Worker aware - uses WebContainer APIs
 */

/**
 * Generate build commands for ecommerce setup
 */
export function generateBuildCommands(projectPath: string = 'ecommerce-app'): string[] {
  return [
    `cd ${projectPath}`,
    'npm install',
    'npm run dev',
  ];
}

/**
 * Generate a single shell command that runs all build steps
 * This is safer for WebContainer execution
 */
export function generateCombinedBuildCommand(projectPath: string = 'ecommerce-app'): string {
  return `cd ${projectPath} && npm install && npm run dev`;
}

/**
 * Parse npm install output to detect progress
 */
export function parseNpmInstallOutput(output: string): {
  isComplete: boolean;
  packageCount?: number;
  progress?: number;
  hasErrors: boolean;
} {
  const hasErrors = output.toLowerCase().includes('error') && !output.includes('npm ERR!');
  const isComplete = output.includes('added') || output.includes('up to date');

  // Try to extract package count
  const match = output.match(/added (\d+) packages/);
  const packageCount = match ? parseInt(match[1], 10) : undefined;

  return {
    isComplete,
    packageCount,
    hasErrors,
  };
}

/**
 * Parse npm run dev output to detect when server is ready
 */
export function parseDevServerOutput(output: string): {
  isReady: boolean;
  port?: number;
  url?: string;
  hasErrors: boolean;
} {
  const hasErrors = output.toLowerCase().includes('error') && !output.includes('EADDRINUSE');

  // Look for common dev server ready indicators
  const isReady =
    output.includes('Local:') ||
    output.includes('ready in') ||
    output.includes('listening on') ||
    output.includes('Server running at') ||
    output.includes('compiled successfully');

  // Try to extract port
  const portMatch = output.match(/(?:port|:)[\s]*(\d{4,5})/i);
  const port = portMatch ? parseInt(portMatch[1], 10) : 3000;

  // Try to extract URL
  const urlMatch = output.match(/(http:\/\/[^\s]+)/);
  const url = urlMatch ? urlMatch[1] : `http://localhost:${port}`;

  return {
    isReady,
    port,
    url,
    hasErrors,
  };
}

/**
 * Build status tracking
 */
export interface BuildStatus {
  phase: 'idle' | 'installing' | 'building' | 'ready' | 'error';
  progress: number; // 0-100
  message: string;
  error?: string;
  devServerUrl?: string;
}

/**
 * Create initial build status
 */
export function createInitialBuildStatus(): BuildStatus {
  return {
    phase: 'idle',
    progress: 0,
    message: 'Ready to start build',
  };
}

/**
 * Update build status based on output
 */
export function updateBuildStatus(
  currentStatus: BuildStatus,
  output: string,
  isError: boolean = false
): BuildStatus {
  if (isError) {
    return {
      ...currentStatus,
      phase: 'error',
      progress: 100,
      message: 'Build failed',
      error: output,
    };
  }

  // Check if npm install is running
  if (output.includes('npm install') || output.includes('npm WARN')) {
    const installStatus = parseNpmInstallOutput(output);
    if (installStatus.isComplete) {
      return {
        ...currentStatus,
        phase: 'building',
        progress: 50,
        message: `Installed ${installStatus.packageCount || '?'} packages. Starting dev server...`,
      };
    }
    return {
      ...currentStatus,
      phase: 'installing',
      progress: 25,
      message: 'Installing dependencies...',
    };
  }

  // Check if dev server is running
  if (output.includes('npm run dev') || output.includes('vite') || output.includes('next dev')) {
    const devStatus = parseDevServerOutput(output);
    if (devStatus.isReady) {
      return {
        ...currentStatus,
        phase: 'ready',
        progress: 100,
        message: `Dev server ready at ${devStatus.url}`,
        devServerUrl: devStatus.url,
      };
    }
    return {
      ...currentStatus,
      phase: 'building',
      progress: 75,
      message: 'Starting dev server...',
    };
  }

  return currentStatus;
}

/**
 * Detect if build is complete
 */
export function isBuildComplete(status: BuildStatus): boolean {
  return status.phase === 'ready' || status.phase === 'error';
}

/**
 * Generate build command with proper error handling
 */
export function generateBuildCommandWithErrorHandling(
  projectPath: string = 'ecommerce-app'
): string {
  return `
set -e
cd ${projectPath}
echo "📦 Installing dependencies..."
npm install
echo "🚀 Starting dev server..."
npm run dev
  `.trim();
}

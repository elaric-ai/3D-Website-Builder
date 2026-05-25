/**
 * Enhanced Shell Process with Git Clone Support
 * Wraps the standard shell process to intercept and handle git clone commands
 */

import type { WebContainer } from '@webcontainer/api';
import type { ITerminal } from '~/types/terminal';
import { withResolvers } from './promises';

interface ShellProcessWithGit {
  process: any;
  terminal: ITerminal;
}

/**
 * Create a shell process with git clone support
 * This wraps the standard shell and intercepts git clone commands
 */
export async function newShellProcessWithGit(
  webcontainer: WebContainer,
  terminal: ITerminal
): Promise<ShellProcessWithGit> {
  const args: string[] = [];

  // Spawn the JSH process
  const process = await webcontainer.spawn('/bin/jsh', ['--osc', ...args], {
    terminal: {
      cols: terminal.cols ?? 80,
      rows: terminal.rows ?? 15,
    },
  });

  const input = process.input.getWriter();
  const output = process.output;

  const jshReady = withResolvers<void>();

  let isInteractive = false;
  let currentCommand = '';
  let isProcessingGitClone = false;

  output.pipeTo(
    new WritableStream({
      write(data) {
        if (!isInteractive) {
          const [, osc] = data.match(/\x1b\]654;([^\x07]+)\x07/) || [];

          if (osc === 'interactive') {
            isInteractive = true;
            jshReady.resolve();
          }
        }

        terminal.write(data);
      },
    }),
  );

  // Intercept terminal input to detect git clone commands
  terminal.onData(async (data) => {
    if (!isInteractive) {
      return;
    }

    // Build up the command as user types
    if (data === '\r' || data === '\n') {
      // User pressed Enter - check if it's a git clone command
      if (currentCommand.trim().startsWith('git clone')) {
        isProcessingGitClone = true;

        // Git clone handling would go here
        terminal.write('\n[git clone not implemented]\n');

        // Reset for next command
        currentCommand = '';
        isProcessingGitClone = false;

        // Don't send to shell - we handled it
        return;
      }

      // Not a git clone command - send to shell normally
      currentCommand = '';
      input.write(data);
    } else if (data === '\u0003') {
      // Ctrl+C - clear command and send to shell
      currentCommand = '';
      input.write(data);
    } else if (data === '\u007f' || data === '\b') {
      // Backspace - update command buffer
      if (currentCommand.length > 0) {
        currentCommand = currentCommand.slice(0, -1);
      }
      input.write(data);
    } else {
      // Regular character - add to command buffer
      currentCommand += data;
      input.write(data);
    }
  });

  await jshReady.promise;

  return {
    process,
    terminal,
  };
}

/**
 * Alternative: Intercept at command execution level
 * Use this if you have a command input field that sends commands
 */
export async function executeCommandWithGitSupport(
  webcontainer: WebContainer,
  terminal: ITerminal,
  command: string
): Promise<number> {
  // Check if it's a git clone command
  if (command.trim().startsWith('git clone')) {
    terminal.write('\n[git clone not implemented]\n');
    return 1;
  }

  // Otherwise, execute normally via shell
  const process = await webcontainer.spawn('/bin/jsh', ['-c', command], {
    terminal: {
      cols: terminal.cols ?? 80,
      rows: terminal.rows ?? 15,
    },
  });

  return await process.exit;
}

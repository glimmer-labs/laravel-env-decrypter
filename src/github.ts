import crypto from 'node:crypto';
import { promises as fs } from 'node:fs';

/**
 * Minimal GitHub Actions workflow-command helpers.
 *
 * The action intentionally ships with no runtime dependencies, so this replaces
 * the handful of functions normally imported from `@actions/core` without
 * requiring a bundler or a checked-in `node_modules`.
 */

const isActions = (): boolean => process.env.GITHUB_ACTIONS === 'true';

const escapeData = (value: string): string =>
  value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

function writeCommand(command: string, message: string): void {
  process.stdout.write(`::${command}::${escapeData(message)}\n`);
}

export function info(message: string): void {
  process.stdout.write(`${message}\n`);
}

export function warning(message: string): void {
  if (isActions()) {
    writeCommand('warning', message);
    return;
  }
  process.stderr.write(`warning: ${message}\n`);
}

export function error(message: string): void {
  if (isActions()) {
    writeCommand('error', message);
    return;
  }
  process.stderr.write(`error: ${message}\n`);
}

export function maskSecret(value: string): void {
  if (isActions() && value.length > 0) {
    process.stdout.write(`::add-mask::${value}\n`);
  }
}

/**
 * Writes a step output using the `GITHUB_OUTPUT` file API, including the
 * multi-line heredoc form so values containing newlines survive intact.
 */
export async function setOutput(name: string, value: string): Promise<void> {
  const outputFile = process.env.GITHUB_OUTPUT;
  if (!outputFile) {
    info(`${name}=${value}`);
    return;
  }

  if (!value.includes('\n')) {
    await fs.appendFile(outputFile, `${name}=${value}\n`, 'utf8');
    return;
  }

  const delimiter = `ghadelimiter_${crypto.randomBytes(16).toString('hex')}`;
  await fs.appendFile(outputFile, `${name}<<${delimiter}\n${value}\n${delimiter}\n`, 'utf8');
}

export function setFailed(message: string): void {
  error(message);
  process.exitCode = 1;
}

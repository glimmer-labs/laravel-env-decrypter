import path from 'node:path';
import { promises as fs } from 'node:fs';

const INPUT_PREFIX = 'INPUT_';

interface InputOptions {
  required?: boolean;
  defaultValue?: string;
}

export function resolveInput(name: string, options: InputOptions = {}): string {
  const envKey = `${INPUT_PREFIX}${name.replace(/[- ]/g, '_').toUpperCase()}`;
  const rawValue = process.env[envKey];

  if (!rawValue || rawValue.trim() === '') {
    if (options.required) {
      throw new Error(`Missing required input '${name}'`);
    }
    return options.defaultValue ?? '';
  }

  return rawValue.trim();
}

export function resolvePath(p: string): string {
  return path.resolve(p);
}

export async function appendOutput(name: string, value: string): Promise<void> {
  const outputFile = process.env.GITHUB_OUTPUT;
  if (!outputFile) {
    return;
  }
  await fs.appendFile(outputFile, `${name}=${value}\n`, 'utf8');
}

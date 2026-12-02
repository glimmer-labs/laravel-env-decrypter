import path from 'node:path';

const INPUT_PREFIX = 'INPUT_';

interface InputOptions {
  required?: boolean;
  defaultValue?: string;
}

export function resolveInput(name: string, options: InputOptions = {}): string {
  const envKey = `${INPUT_PREFIX}${name.replace(/[- ]/g, '_').toUpperCase()}`;
  const rawValue = process.env[envKey];

  if (rawValue === undefined || rawValue.trim() === '') {
    if (options.required) {
      throw new Error(`Missing required input '${name}'`);
    }
    return options.defaultValue ?? '';
  }

  return rawValue.trim();
}

export function resolveBooleanInput(name: string, defaultValue = false): boolean {
  const rawValue = resolveInput(name);
  if (rawValue === '') {
    return defaultValue;
  }

  const normalized = rawValue.toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }

  throw new Error(`Input '${name}' must be a boolean (true/false), got '${rawValue}'`);
}

/**
 * GitHub runs JavaScript actions with the workspace as the current directory,
 * but resolving against `GITHUB_WORKSPACE` explicitly keeps path handling
 * predictable in local runs and future runner changes.
 */
export function workspaceDirectory(): string {
  return process.env.GITHUB_WORKSPACE || process.cwd();
}

export function resolvePath(inputPath: string): string {
  return path.resolve(workspaceDirectory(), inputPath);
}

export function isInsideDirectory(candidate: string, directory: string): boolean {
  const relative = path.relative(path.resolve(directory), path.resolve(candidate));
  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

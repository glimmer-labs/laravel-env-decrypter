import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { warning } from './github.js';
import { isInsideDirectory, workspaceDirectory } from './io.js';

const execFileAsync = promisify(execFile);

/**
 * Warns when the decrypted file lands inside the checked-out repository and is
 * not git-ignored. This catches the common "decrypt then `git add -A`" or
 * "upload the whole workspace as an artifact" secret leak.
 */
export async function warnIfOutputMayBeCommitted(outputPath: string): Promise<void> {
  const workspace = workspaceDirectory();
  if (!isInsideDirectory(outputPath, workspace)) {
    return;
  }

  const relative = path.relative(workspace, outputPath);

  try {
    await execFileAsync('git', ['check-ignore', '-q', '--', relative], { cwd: workspace });
  } catch (error) {
    const exitCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? (error as { code?: unknown }).code
        : undefined;

    if (exitCode === 1) {
      warning(
        `'${relative}' is inside the repository and is not ignored by git. ` +
          'Never commit it or upload the workspace as an artifact.'
      );
    }
  }
}

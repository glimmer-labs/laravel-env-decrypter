import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  isInsideDirectory,
  resolveBooleanInput,
  resolveInput,
  resolvePath,
  workspaceDirectory
} from '../src/io.js';

function withEnv<T>(key: string, value: string | undefined, fn: () => T): T {
  const previous = process.env[key];
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
  try {
    return fn();
  } finally {
    if (previous === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = previous;
    }
  }
}

test('resolveInput reads and trims INPUT_ variables', () => {
  withEnv('INPUT_ENV_KEY', '  abc  ', () => {
    assert.equal(resolveInput('env_key'), 'abc');
  });
});

test('resolveInput normalizes hyphens and spaces to underscores', () => {
  withEnv('INPUT_MY_VALUE', 'x', () => {
    assert.equal(resolveInput('my-value'), 'x');
    assert.equal(resolveInput('my value'), 'x');
  });
});

test('resolveInput falls back to the default for empty values', () => {
  withEnv('INPUT_CIPHER', '   ', () => {
    assert.equal(resolveInput('cipher', { defaultValue: 'aes-256-cbc' }), 'aes-256-cbc');
  });
});

test('resolveInput throws for a missing required input', () => {
  withEnv('INPUT_ENV_KEY', undefined, () => {
    assert.throws(() => resolveInput('env_key', { required: true }), /Missing required input/);
  });
});

test('resolveBooleanInput accepts common truthy and falsy spellings', () => {
  for (const value of ['true', 'TRUE', '1', 'yes']) {
    withEnv('INPUT_VERIFY_ONLY', value, () => {
      assert.equal(resolveBooleanInput('verify_only'), true);
    });
  }
  for (const value of ['false', '0', 'no']) {
    withEnv('INPUT_VERIFY_ONLY', value, () => {
      assert.equal(resolveBooleanInput('verify_only'), false);
    });
  }
});

test('resolveBooleanInput uses the default when unset', () => {
  withEnv('INPUT_VERIFY_ONLY', undefined, () => {
    assert.equal(resolveBooleanInput('verify_only'), false);
    assert.equal(resolveBooleanInput('verify_only', true), true);
  });
});

test('resolveBooleanInput rejects ambiguous values', () => {
  withEnv('INPUT_VERIFY_ONLY', 'maybe', () => {
    assert.throws(() => resolveBooleanInput('verify_only'), /must be a boolean/);
  });
});

test('resolvePath resolves relative paths against GITHUB_WORKSPACE', () => {
  withEnv('GITHUB_WORKSPACE', '/work/repo', () => {
    assert.equal(workspaceDirectory(), '/work/repo');
    assert.equal(resolvePath('.env'), path.resolve('/work/repo/.env'));
  });
});

test('resolvePath keeps absolute paths unchanged', () => {
  withEnv('GITHUB_WORKSPACE', '/work/repo', () => {
    assert.equal(resolvePath('/tmp/.env'), path.resolve('/tmp/.env'));
  });
});

test('workspaceDirectory falls back to cwd', () => {
  withEnv('GITHUB_WORKSPACE', undefined, () => {
    assert.equal(workspaceDirectory(), process.cwd());
  });
});

test('isInsideDirectory only matches descendants', () => {
  assert.equal(isInsideDirectory('/work/repo/.env', '/work/repo'), true);
  assert.equal(isInsideDirectory('/work/repo/sub/.env', '/work/repo'), true);
  assert.equal(isInsideDirectory('/work/repo/..foo/.env', '/work/repo'), true);
  assert.equal(isInsideDirectory('/work/repo', '/work/repo'), false);
  assert.equal(isInsideDirectory('/work/repo/../other/.env', '/work/repo'), false);
  assert.equal(isInsideDirectory('/work/other/.env', '/work/repo'), false);
});

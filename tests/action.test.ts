import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../src/action.js';
import { KEY_AES_128, KEY_AES_256, makeTempDir } from './helpers.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUBS_DIR = path.join(repoRoot, 'tests', 'stubs');
const CBC_FILE = path.join(STUBS_DIR, '.env.encrypted.aes-256-cbc');
const expectedEnv = await fs.readFile(path.join(STUBS_DIR, '.env.original'));

function resetActionEnv(): void {
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('INPUT_')) {
      delete process.env[key];
    }
  }
  delete process.env.GITHUB_OUTPUT;
  delete process.env.GITHUB_WORKSPACE;
}

function applyInputs(inputs: Record<string, string>): void {
  for (const [name, value] of Object.entries(inputs)) {
    process.env[`INPUT_${name.toUpperCase()}`] = value;
  }
}

function baseInputs(outputPath: string): Record<string, string> {
  return {
    env_key: KEY_AES_256,
    encrypted_file: CBC_FILE,
    output_file: outputPath
  };
}

test('decrypts the file and sets the env_path output', async (t) => {
  resetActionEnv();
  t.after(resetActionEnv);

  const directory = await makeTempDir();
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const outputPath = path.join(directory, '.env');
  const githubOutput = path.join(directory, 'github-output');
  process.env.GITHUB_WORKSPACE = directory;
  process.env.GITHUB_OUTPUT = githubOutput;
  applyInputs(baseInputs(outputPath));

  await run();

  assert.deepEqual(await fs.readFile(outputPath), expectedEnv);
  assert.ok((await fs.readFile(githubOutput, 'utf8')).includes(`env_path=${outputPath}`));
});

test('verify_only decrypts without writing a file or output', async (t) => {
  resetActionEnv();
  t.after(resetActionEnv);

  const directory = await makeTempDir();
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const outputPath = path.join(directory, '.env');
  const githubOutput = path.join(directory, 'github-output');
  process.env.GITHUB_OUTPUT = githubOutput;
  applyInputs({ ...baseInputs(outputPath), verify_only: 'true' });

  await run();

  await assert.rejects(fs.stat(outputPath), { code: 'ENOENT' });
  await assert.rejects(fs.stat(githubOutput), { code: 'ENOENT' });
});

test('accepts a matching expect_sha256', async (t) => {
  resetActionEnv();
  t.after(resetActionEnv);

  const directory = await makeTempDir();
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const digest = crypto.createHash('sha256').update(expectedEnv).digest('hex');
  applyInputs({
    ...baseInputs(path.join(directory, '.env')),
    expect_sha256: digest,
    verify_only: 'true'
  });

  await run();
});

test('rejects a mismatched expect_sha256', async (t) => {
  resetActionEnv();
  t.after(resetActionEnv);

  const directory = await makeTempDir();
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  applyInputs({
    ...baseInputs(path.join(directory, '.env')),
    expect_sha256: '0'.repeat(64),
    verify_only: 'true'
  });

  await assert.rejects(run(), /SHA-256 mismatch/);
});

test('rejects a malformed expect_sha256', async (t) => {
  resetActionEnv();
  t.after(resetActionEnv);

  const directory = await makeTempDir();
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  applyInputs({
    ...baseInputs(path.join(directory, '.env')),
    expect_sha256: 'nope',
    verify_only: 'true'
  });

  await assert.rejects(run(), /64-character hexadecimal/);
});

test('refuses to overwrite the encrypted file', async (t) => {
  resetActionEnv();
  t.after(resetActionEnv);

  const original = await fs.readFile(CBC_FILE);
  applyInputs({ env_key: KEY_AES_256, encrypted_file: CBC_FILE, output_file: CBC_FILE });

  await assert.rejects(run(), /must point to different paths/);
  assert.deepEqual(await fs.readFile(CBC_FILE), original);
});

test('resolves relative inputs against GITHUB_WORKSPACE', async (t) => {
  resetActionEnv();
  t.after(resetActionEnv);

  const directory = await makeTempDir();
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const outputPath = path.join(directory, '.env');
  process.env.GITHUB_WORKSPACE = STUBS_DIR;
  applyInputs({
    env_key: KEY_AES_128,
    cipher: 'aes-128-cbc',
    encrypted_file: '.env.encrypted.aes-128-cbc',
    output_file: outputPath
  });

  await run();

  assert.deepEqual(await fs.readFile(outputPath), expectedEnv);
});

test('fails when env_key is missing', async (t) => {
  resetActionEnv();
  t.after(resetActionEnv);

  await assert.rejects(run(), /Missing required input 'env_key'/);
});

test('fails when verify_only is not a boolean', async (t) => {
  resetActionEnv();
  t.after(resetActionEnv);

  const directory = await makeTempDir();
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  applyInputs({ ...baseInputs(path.join(directory, '.env')), verify_only: 'maybe' });

  await assert.rejects(run(), /must be a boolean/);
});

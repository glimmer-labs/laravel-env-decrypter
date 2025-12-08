import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { promises as fs } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { decryptEnv } from '../src/decrypt.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const STUBS_DIR = path.join(repoRoot, 'tests', 'stubs');

const EXPECTED_ENV_PATH = path.join(STUBS_DIR, '.env.original');
const KEY_AES_256 = 'base64:vEuO2aXt5u6YzPLbXj5pRCbP+8oZSPQDVgA74kYC5Os=';
const KEY_AES_128 = 'base64:tsSpv8XGIfkoVJureN+tpw==';

const VECTORS = [
  { cipher: 'aes-128-cbc', file: '.env.encrypted.aes-128-cbc', key: KEY_AES_128 },
  { cipher: 'aes-256-cbc', file: '.env.encrypted.aes-256-cbc', key: KEY_AES_256 },
  { cipher: 'aes-128-gcm', file: '.env.encrypted.aes-128-gcm', key: KEY_AES_128 },
  { cipher: 'aes-256-gcm', file: '.env.encrypted.aes-256-gcm', key: KEY_AES_256 }
] as const;

const canonicalize = (value: string) => value.replace(/\r\n/g, '\n').trimEnd();
const expectedEnv = canonicalize(await fs.readFile(EXPECTED_ENV_PATH, 'utf8'));

for (const vector of VECTORS) {
  test(`decrypts ${vector.cipher} payloads`, async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'env-dec-'));
    const outputPath = path.join(tmpDir, `.env.${vector.cipher}.out`);
    try {
      const encryptedPath = path.join(STUBS_DIR, vector.file);
      const resultPath = await decryptEnv({
        envKey: vector.key,
        cipher: vector.cipher,
        encryptedPath,
        outputPath
      });
      const decrypted = canonicalize(await fs.readFile(resultPath, 'utf8'));
      assert.strictEqual(decrypted, expectedEnv);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
}

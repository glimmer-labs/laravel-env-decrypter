import crypto, { type DecipherGCM } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { CipherName } from './constants.js';
import {
  decodeBase64,
  getCipherConfig,
  sanitizeLaravelValue,
  verifyMac,
  type LaravelPayload
} from './utils.js';

export interface DecryptOptions {
  envKey: string;
  cipher: string;
  encryptedPath: string;
}

export interface DecryptResult {
  contents: string;
  cipherName: CipherName;
}

function decodeEnvKey(envKey: string, expectedSize: number): Buffer {
  if (!envKey.startsWith('base64:')) {
    throw new Error("env_key must include the 'base64:' prefix");
  }

  const key = decodeBase64(envKey.slice('base64:'.length), 'env_key');
  if (key.length !== expectedSize) {
    throw new Error(
      `env_key must decode to ${expectedSize} bytes for the selected cipher (got ${key.length})`
    );
  }
  return key;
}

function parsePayload(content: string): LaravelPayload {
  let parsed: unknown;
  try {
    const json = decodeBase64(content, 'encrypted file').toString('utf8');
    parsed = JSON.parse(json);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to decode encrypted payload: ${reason}`, { cause: error });
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Failed to decode encrypted payload: expected a JSON object');
  }

  const payload = parsed as Record<string, unknown>;
  for (const field of ['iv', 'value'] as const) {
    if (typeof payload[field] !== 'string' || payload[field] === '') {
      throw new Error(`Failed to decode encrypted payload: missing '${field}' field`);
    }
  }
  for (const field of ['mac', 'tag'] as const) {
    const value = payload[field];
    if (value !== undefined && typeof value !== 'string') {
      throw new Error(`Failed to decode encrypted payload: '${field}' must be a string`);
    }
  }

  return payload as unknown as LaravelPayload;
}

function readErrorMessage(encryptedPath: string, error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (code === 'ENOENT') {
      return `Encrypted file not found at '${encryptedPath}'. Generate it with 'php artisan env:encrypt'.`;
    }
    if (code === 'EACCES' || code === 'EPERM') {
      return `Cannot read encrypted file '${encryptedPath}': permission denied`;
    }
    if (code === 'EISDIR') {
      return `Encrypted file path '${encryptedPath}' is a directory`;
    }
  }
  const reason = error instanceof Error ? error.message : String(error);
  return `Failed to read encrypted file '${encryptedPath}': ${reason}`;
}

export async function decryptEnv(options: DecryptOptions): Promise<DecryptResult> {
  const { cipher: cipherInput, envKey, encryptedPath } = options;
  const { cipherName, config } = getCipherConfig(cipherInput);
  const key = decodeEnvKey(envKey, config.size);

  let encryptedBody: string;
  try {
    encryptedBody = await fs.readFile(encryptedPath, 'utf8');
  } catch (error) {
    throw new Error(readErrorMessage(encryptedPath, error), { cause: error });
  }

  const payload = parsePayload(encryptedBody);
  const iv = decodeBase64(payload.iv, 'iv');
  if (iv.length !== config.ivLength) {
    throw new Error(`iv must be ${config.ivLength} bytes for ${cipherName} (got ${iv.length})`);
  }
  const cipherText = decodeBase64(payload.value, 'value');

  if (!config.aead) {
    if (!payload.mac) {
      throw new Error("Encrypted payload must include 'mac' for CBC ciphers");
    }
    verifyMac(payload.iv, payload.value, payload.mac, key);
  }

  const decipher = crypto.createDecipheriv(cipherName, key, iv);
  if (config.aead) {
    if (!payload.tag) {
      throw new Error("Encrypted payload must include 'tag' for GCM ciphers");
    }
    const tag = decodeBase64(payload.tag, 'tag');
    if (tag.length !== 16) {
      throw new Error(`GCM tag must be 16 bytes (got ${tag.length})`);
    }
    (decipher as DecipherGCM).setAuthTag(tag);
  }

  let decrypted: Buffer;
  try {
    decrypted = Buffer.concat([decipher.update(cipherText), decipher.final()]);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Decryption failed: ${reason}`, { cause: error });
  }

  let contents: string;
  try {
    contents = new TextDecoder('utf-8', { fatal: true }).decode(decrypted);
  } catch (error) {
    throw new Error('Decrypted payload is not valid UTF-8', { cause: error });
  }

  return { contents: sanitizeLaravelValue(contents), cipherName };
}

/**
 * Writes the decrypted contents with `0600` permissions and replaces the
 * destination atomically, so a crash never leaves a partial `.env` behind.
 */
export async function writeEnvFile(outputPath: string, contents: string): Promise<void> {
  const directory = path.dirname(outputPath);
  await fs.mkdir(directory, { recursive: true });

  const tempPath = path.join(
    directory,
    `.${path.basename(outputPath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  );

  try {
    await fs.writeFile(tempPath, contents, { encoding: 'utf8', mode: 0o600 });
    await fs.rename(tempPath, outputPath);
  } catch (error) {
    await fs.rm(tempPath, { force: true }).catch(() => undefined);
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to write '${outputPath}': ${reason}`, { cause: error });
  }
}

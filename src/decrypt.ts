import crypto, { type DecipherGCM } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { getCipherConfig, sanitizeLaravelValue, verifyMac, type LaravelPayload } from './utils.js';

interface DecryptOptions {
  envKey: string;
  cipher: string;
  encryptedPath: string;
  outputPath: string;
}

function decodeEnvKey(envKey: string, expectedSize: number): Buffer {
  if (!envKey.startsWith('base64:')) {
    throw new Error("env_key must include the 'base64:' prefix");
  }
  const keyBuffer = Buffer.from(envKey.slice('base64:'.length), 'base64');
  if (keyBuffer.length !== expectedSize) {
    throw new Error(`env_key must decode to ${expectedSize} bytes for the selected cipher (got ${keyBuffer.length})`);
  }
  return keyBuffer;
}

function parsePayload(content: string): LaravelPayload {
  try {
    const json = Buffer.from(content.trim(), 'base64').toString('utf8');
    const payload = JSON.parse(json);
    if (!payload?.iv || !payload?.value) {
      throw new Error('Payload must include iv and value fields.');
    }
    return payload;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to decode encrypted payload: ${reason}`);
  }
}

export async function decryptEnv(options: DecryptOptions): Promise<string> {
  const { cipher: cipherInput, envKey, encryptedPath, outputPath } = options;
  const { cipherName, config } = getCipherConfig(cipherInput);
  const key = decodeEnvKey(envKey, config.size);

  const encryptedBody = await fs.readFile(encryptedPath, 'utf8');
  const payload = parsePayload(encryptedBody);
  const iv = Buffer.from(payload.iv, 'base64');
  const cipherText = Buffer.from(payload.value, 'base64');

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
    const tag = Buffer.from(payload.tag, 'base64');
    if (tag.length !== 16) {
      throw new Error('GCM tag must be 16 bytes.');
    }
    (decipher as DecipherGCM).setAuthTag(tag);
  }

  let decrypted: string;
  try {
    decrypted = Buffer.concat([decipher.update(cipherText), decipher.final()]).toString('utf8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Decryption failed: ${reason}`);
  }

  const sanitized = sanitizeLaravelValue(decrypted);
  await fs.writeFile(outputPath, sanitized, 'utf8');
  return outputPath;
}

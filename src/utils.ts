import crypto from 'node:crypto';
import { SUPPORTED_CIPHERS, type CipherConfig, type CipherName } from './constants.js';

export interface LaravelPayload {
  iv: string;
  value: string;
  mac?: string;
  tag?: string;
}

const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const HEX_PATTERN = /^(?:[0-9a-fA-F]{2})+$/;
const SERIALIZED_HEADER = /^s:(\d+):"/;

export function getCipherConfig(name: string): { cipherName: CipherName; config: CipherConfig } {
  const lowered = name.trim().toLowerCase();
  const config = SUPPORTED_CIPHERS[lowered as CipherName] as CipherConfig | undefined;
  if (!config) {
    const supported = Object.keys(SUPPORTED_CIPHERS).join(', ');
    throw new Error(`Unsupported cipher '${name}'. Supported ciphers: ${supported}`);
  }
  return { cipherName: lowered as CipherName, config };
}

/**
 * Laravel stores the encrypted plaintext as a PHP serialized string
 * (`s:<bytes>:"...";`). Strip the wrapper, validating the declared byte length
 * so that a malformed payload fails loudly instead of silently producing a
 * truncated `.env`.
 */
export function sanitizeLaravelValue(value: string): string {
  const match = SERIALIZED_HEADER.exec(value);
  if (!match) {
    return value;
  }

  const declaredLength = match[1] === undefined ? Number.NaN : Number(match[1]);
  if (!Number.isSafeInteger(declaredLength)) {
    throw new Error('Decrypted payload has an invalid PHP serialized length header');
  }

  if (!value.endsWith('";')) {
    throw new Error("Missing closing '\";' delimiter in the PHP serialized payload");
  }

  const body = value.slice(match[0].length, -2);
  const actualLength = Buffer.byteLength(body, 'utf8');
  if (actualLength !== declaredLength) {
    throw new Error(
      `Decrypted payload length mismatch: header declares ${declaredLength} bytes, payload has ${actualLength}`
    );
  }

  return body;
}

export function decodeBase64(value: string, label: string): Buffer {
  const normalized = value.trim();
  if (normalized.length === 0 || !BASE64_PATTERN.test(normalized)) {
    throw new Error(`${label} is not valid base64`);
  }
  return Buffer.from(normalized, 'base64');
}

export function decodeHex(value: string, label: string): Buffer {
  const normalized = value.trim();
  if (normalized.length === 0 || !HEX_PATTERN.test(normalized)) {
    throw new Error(`${label} is not valid hexadecimal`);
  }
  return Buffer.from(normalized, 'hex');
}

export function verifyMac(iv: string, value: string, mac: string, key: Buffer): void {
  const expected = decodeHex(mac, 'mac');
  if (expected.length !== 32) {
    throw new Error(`mac must be a 32-byte SHA-256 HMAC (got ${expected.length} bytes)`);
  }

  const actual = crypto
    .createHmac('sha256', key)
    .update(iv + value)
    .digest();
  if (!crypto.timingSafeEqual(actual, expected)) {
    throw new Error(
      'MAC verification failed: the env_key or cipher is wrong, or the encrypted file was modified'
    );
  }
}

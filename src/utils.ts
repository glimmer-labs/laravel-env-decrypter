import crypto from 'node:crypto';
import { SUPPORTED_CIPHERS, type CipherName, type CipherConfig } from './constants.js';

export interface LaravelPayload {
  iv: string;
  value: string;
  mac?: string;
  tag?: string;
}

const SERIALIZED_PATTERN = /^s:\d+:"[\s\S]*";$/;

export function getCipherConfig(name: string): { cipherName: CipherName; config: CipherConfig } {
  const lowered = name.toLowerCase() as CipherName;
  const config = SUPPORTED_CIPHERS[lowered];
  if (!config) {
    const supported = Object.keys(SUPPORTED_CIPHERS).join(', ');
    throw new Error(`Unsupported cipher '${name}'. Supported ciphers: ${supported}`);
  }
  return { cipherName: lowered, config };
}

export function sanitizeLaravelValue(value: string): string {
  if (SERIALIZED_PATTERN.test(value)) {
    return value.replace(/^s:\d+:"/, '').replace(/";$/, '');
  }
  return value;
}

export function verifyMac(iv: string, value: string, mac: string, key: Buffer): void {
  const macActual = crypto.createHmac('sha256', key).update(iv + value).digest();
  const macExpected = Buffer.from(mac, 'hex');
  if (macActual.length !== macExpected.length || !crypto.timingSafeEqual(macActual, macExpected)) {
    throw new Error('MAC verification failed');
  }
  console.log('✅ MAC verified');
}

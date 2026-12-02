import crypto from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const STUBS_DIR = path.resolve(here, '..', 'tests', 'stubs');
export const EXPECTED_ENV_PATH = path.join(STUBS_DIR, '.env.original');

export const KEY_AES_256 = 'base64:vEuO2aXt5u6YzPLbXj5pRCbP+8oZSPQDVgA74kYC5Os=';
export const KEY_AES_128 = 'base64:tsSpv8XGIfkoVJureN+tpw==';

export interface Vector {
  cipher: string;
  file: string;
  key: string;
}

export const VECTORS: readonly Vector[] = [
  { cipher: 'aes-128-cbc', file: '.env.encrypted.aes-128-cbc', key: KEY_AES_128 },
  { cipher: 'aes-256-cbc', file: '.env.encrypted.aes-256-cbc', key: KEY_AES_256 },
  { cipher: 'aes-128-gcm', file: '.env.encrypted.aes-128-gcm', key: KEY_AES_128 },
  { cipher: 'aes-256-gcm', file: '.env.encrypted.aes-256-gcm', key: KEY_AES_256 }
];

export type Payload = Record<string, unknown>;

export async function readPayload(filePath: string): Promise<Payload> {
  const raw = await fs.readFile(filePath, 'utf8');
  return JSON.parse(Buffer.from(raw.trim(), 'base64').toString('utf8')) as Payload;
}

export function encodePayload(payload: Payload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
}

let payloadCounter = 0;

export async function writePayload(directory: string, payload: Payload): Promise<string> {
  payloadCounter += 1;
  const filePath = path.join(directory, `payload-${payloadCounter}.json`);
  await fs.writeFile(filePath, encodePayload(payload), 'utf8');
  return filePath;
}

export async function makeTempDir(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'env-dec-'));
}

/**
 * Builds a CBC payload for arbitrary plaintext bytes, used to exercise
 * failure paths that the committed fixtures do not cover.
 */
export function buildCbcPayload(plaintext: Buffer, key: string): Payload {
  const keyBuffer = Buffer.from(key.slice('base64:'.length), 'base64');
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', keyBuffer, iv);
  const value = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const ivBase64 = iv.toString('base64');
  const valueBase64 = value.toString('base64');
  const mac = crypto
    .createHmac('sha256', keyBuffer)
    .update(ivBase64 + valueBase64)
    .digest('hex');
  return { iv: ivBase64, value: valueBase64, mac, tag: '' };
}

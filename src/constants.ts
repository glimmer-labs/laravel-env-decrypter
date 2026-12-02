export const SUPPORTED_CIPHERS = {
  'aes-128-cbc': { size: 16, aead: false, ivLength: 16 },
  'aes-256-cbc': { size: 32, aead: false, ivLength: 16 },
  'aes-128-gcm': { size: 16, aead: true, ivLength: 12 },
  'aes-256-gcm': { size: 32, aead: true, ivLength: 12 }
} as const;

export type CipherName = keyof typeof SUPPORTED_CIPHERS;

export interface CipherConfig {
  size: number;
  aead: boolean;
  ivLength: number;
}

export const DEFAULT_CIPHER: CipherName = 'aes-256-cbc';
export const DEFAULT_ENCRYPTED_FILE = '.env.encrypted';
export const DEFAULT_OUTPUT_FILE = '.env';

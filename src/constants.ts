export const SUPPORTED_CIPHERS = {
  'aes-128-cbc': { size: 16, aead: false },
  'aes-256-cbc': { size: 32, aead: false },
  'aes-128-gcm': { size: 16, aead: true },
  'aes-256-gcm': { size: 32, aead: true }
} as const;

export type CipherName = keyof typeof SUPPORTED_CIPHERS;

export interface CipherConfig {
  size: number;
  aead: boolean;
}

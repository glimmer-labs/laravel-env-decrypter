export const SUPPORTED_CIPHERS = {
    'aes-128-cbc': { size: 16, aead: false, ivLength: 16 },
    'aes-256-cbc': { size: 32, aead: false, ivLength: 16 },
    'aes-128-gcm': { size: 16, aead: true, ivLength: 12 },
    'aes-256-gcm': { size: 32, aead: true, ivLength: 12 }
};
export const DEFAULT_CIPHER = 'aes-256-cbc';
export const DEFAULT_ENCRYPTED_FILE = '.env.encrypted';
export const DEFAULT_OUTPUT_FILE = '.env';

export const SUPPORTED_CIPHERS = {
    'aes-128-cbc': { size: 16, aead: false },
    'aes-256-cbc': { size: 32, aead: false },
    'aes-128-gcm': { size: 16, aead: true },
    'aes-256-gcm': { size: 32, aead: true }
};

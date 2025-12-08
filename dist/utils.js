import crypto from 'node:crypto';
import { SUPPORTED_CIPHERS } from './constants.js';
const SERIALIZED_PATTERN = /^s:\d+:"[\s\S]*";$/;
export function getCipherConfig(name) {
    const lowered = name.toLowerCase();
    const config = SUPPORTED_CIPHERS[lowered];
    if (!config) {
        const supported = Object.keys(SUPPORTED_CIPHERS).join(', ');
        throw new Error(`Unsupported cipher '${name}'. Supported ciphers: ${supported}`);
    }
    return { cipherName: lowered, config };
}
export function sanitizeLaravelValue(value) {
    if (SERIALIZED_PATTERN.test(value)) {
        return value.replace(/^s:\d+:"/, '').replace(/";$/, '');
    }
    return value;
}
export function verifyMac(iv, value, mac, key) {
    const macActual = crypto.createHmac('sha256', key).update(iv + value).digest();
    const macExpected = Buffer.from(mac, 'hex');
    if (macActual.length !== macExpected.length || !crypto.timingSafeEqual(macActual, macExpected)) {
        throw new Error('MAC verification failed');
    }
    console.log('✅ MAC verified');
}

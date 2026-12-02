import crypto from 'node:crypto';
import path from 'node:path';
import { DEFAULT_CIPHER, DEFAULT_ENCRYPTED_FILE, DEFAULT_OUTPUT_FILE } from './constants.js';
import { decryptEnv, writeEnvFile } from './decrypt.js';
import { info, maskSecret, setOutput } from './github.js';
import { resolveBooleanInput, resolveInput, resolvePath } from './io.js';
import { warnIfOutputMayBeCommitted } from './safety.js';
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
function verifyExpectedDigest(contents, expected) {
    if (!SHA256_PATTERN.test(expected)) {
        throw new Error("Input 'expect_sha256' must be a 64-character hexadecimal SHA-256 digest");
    }
    const actual = crypto.createHash('sha256').update(contents, 'utf8').digest('hex');
    if (actual !== expected) {
        throw new Error(`Decrypted content SHA-256 mismatch: expected ${expected}, got ${actual}`);
    }
}
export async function run() {
    const envKey = resolveInput('env_key', { required: true });
    maskSecret(envKey);
    const cipher = resolveInput('cipher', { defaultValue: DEFAULT_CIPHER });
    const encryptedFile = resolvePath(resolveInput('encrypted_file', { defaultValue: DEFAULT_ENCRYPTED_FILE }));
    const outputFile = resolvePath(resolveInput('output_file', { defaultValue: DEFAULT_OUTPUT_FILE }));
    const verifyOnly = resolveBooleanInput('verify_only');
    const expectSha256 = resolveInput('expect_sha256').toLowerCase();
    if (!verifyOnly && path.resolve(encryptedFile) === path.resolve(outputFile)) {
        throw new Error("'encrypted_file' and 'output_file' must point to different paths");
    }
    const { contents, cipherName } = await decryptEnv({
        envKey,
        cipher,
        encryptedPath: encryptedFile
    });
    if (expectSha256 !== '') {
        verifyExpectedDigest(contents, expectSha256);
    }
    if (verifyOnly) {
        info(`✅ '${encryptedFile}' decrypted successfully using ${cipherName} (verify_only, no file written)`);
        return;
    }
    await warnIfOutputMayBeCommitted(outputFile);
    await writeEnvFile(outputFile, contents);
    await setOutput('env_path', outputFile);
    info(`✅ '${outputFile}' decrypted using ${cipherName}`);
}

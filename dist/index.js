import { resolveInput, resolvePath, appendOutput } from './io.js';
import { decryptEnv } from './decrypt.js';
async function run() {
    const envKey = resolveInput('env_key', { required: true });
    const cipher = resolveInput('cipher', { defaultValue: 'aes-256-cbc' });
    const encryptedFile = resolvePath(resolveInput('encrypted_file', { defaultValue: '.env.encrypted' }));
    const outputFile = resolvePath(resolveInput('output_file', { defaultValue: '.env' }));
    const resultPath = await decryptEnv({
        envKey,
        cipher,
        encryptedPath: encryptedFile,
        outputPath: outputFile
    });
    await appendOutput('env_path', resultPath);
    console.log(`✅ '${resultPath}' decrypted using ${cipher.toLowerCase()}`);
}
run().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`❌ ${message}`);
    process.exit(1);
});

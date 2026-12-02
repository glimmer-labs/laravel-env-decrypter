import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { decryptEnv, writeEnvFile } from '../src/decrypt.js';
import {
  EXPECTED_ENV_PATH,
  KEY_AES_256,
  STUBS_DIR,
  VECTORS,
  buildCbcPayload,
  makeTempDir,
  readPayload,
  writePayload,
  type Payload
} from './helpers.js';

const expectedEnv = await fs.readFile(EXPECTED_ENV_PATH);
const CBC_FILE = path.join(STUBS_DIR, '.env.encrypted.aes-256-cbc');
const GCM_FILE = path.join(STUBS_DIR, '.env.encrypted.aes-256-gcm');

function flipBase64Character(value: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const first = value[0];
  const index = first === undefined ? -1 : alphabet.indexOf(first);
  return alphabet[(index + 1) % alphabet.length] + value.slice(1);
}

async function expectDecryptFailure(
  payload: Payload,
  cipher: string,
  expected: RegExp,
  key = KEY_AES_256
): Promise<void> {
  const directory = await makeTempDir();
  try {
    const encryptedPath = await writePayload(directory, payload);
    await assert.rejects(() => decryptEnv({ envKey: key, cipher, encryptedPath }), expected);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

for (const vector of VECTORS) {
  test(`decrypts ${vector.cipher} payloads byte-for-byte`, async () => {
    const directory = await makeTempDir();
    try {
      const outputPath = path.join(directory, '.env');
      const result = await decryptEnv({
        envKey: vector.key,
        cipher: vector.cipher,
        encryptedPath: path.join(STUBS_DIR, vector.file)
      });

      assert.equal(result.cipherName, vector.cipher);
      await writeEnvFile(outputPath, result.contents);
      assert.deepEqual(await fs.readFile(outputPath), expectedEnv);

      if (process.platform !== 'win32') {
        assert.equal((await fs.stat(outputPath)).mode & 0o777, 0o600);
      }
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
}

test('rejects a wrong key', async () => {
  const otherKey = `base64:${Buffer.alloc(32, 0x42).toString('base64')}`;
  await expectDecryptFailure(
    await readPayload(CBC_FILE),
    'aes-256-cbc',
    /MAC verification failed/,
    otherKey
  );
});

test('rejects tampered CBC ciphertext', async () => {
  const payload = await readPayload(CBC_FILE);
  payload.value = flipBase64Character(payload.value as string);
  await expectDecryptFailure(payload, 'aes-256-cbc', /MAC verification failed/);
});

test('rejects a tampered GCM authentication tag', async () => {
  const payload = await readPayload(GCM_FILE);
  payload.tag = flipBase64Character(payload.tag as string);
  await expectDecryptFailure(payload, 'aes-256-gcm', /Decryption failed/);
});

test('rejects a CBC payload without a mac', async () => {
  const payload = await readPayload(CBC_FILE);
  delete payload.mac;
  await expectDecryptFailure(payload, 'aes-256-cbc', /must include 'mac'/);
});

test('rejects a GCM payload without a tag', async () => {
  const payload = await readPayload(GCM_FILE);
  delete payload.tag;
  await expectDecryptFailure(payload, 'aes-256-gcm', /must include 'tag'/);
});

test('rejects a non-hex mac', async () => {
  const payload = await readPayload(CBC_FILE);
  payload.mac = 'not-hex';
  await expectDecryptFailure(payload, 'aes-256-cbc', /mac is not valid hexadecimal/);
});

test('rejects a mac of the wrong length', async () => {
  const payload = await readPayload(CBC_FILE);
  payload.mac = 'abcdef';
  await expectDecryptFailure(payload, 'aes-256-cbc', /mac must be a 32-byte/);
});

test('rejects an iv that is not base64', async () => {
  const payload = await readPayload(CBC_FILE);
  payload.iv = '!!!not-base64!!!';
  await expectDecryptFailure(payload, 'aes-256-cbc', /iv is not valid base64/);
});

test('rejects an iv of the wrong length', async () => {
  const payload = await readPayload(CBC_FILE);
  payload.iv = Buffer.alloc(8).toString('base64');
  await expectDecryptFailure(payload, 'aes-256-cbc', /iv must be 16 bytes/);
});

test('rejects a key without the base64 prefix', async () => {
  await assert.rejects(
    () =>
      decryptEnv({
        envKey: KEY_AES_256.replace('base64:', ''),
        cipher: 'aes-256-cbc',
        encryptedPath: CBC_FILE
      }),
    /must include the 'base64:' prefix/
  );
});

test('rejects a key of the wrong size', async () => {
  await assert.rejects(
    () =>
      decryptEnv({
        envKey: `base64:${Buffer.alloc(16).toString('base64')}`,
        cipher: 'aes-256-cbc',
        encryptedPath: CBC_FILE
      }),
    /env_key must decode to 32 bytes/
  );
});

test('rejects an unsupported cipher', async () => {
  await assert.rejects(
    () => decryptEnv({ envKey: KEY_AES_256, cipher: 'des-ede3', encryptedPath: CBC_FILE }),
    /Unsupported cipher 'des-ede3'/
  );
});

test('rejects a payload that is not base64', async () => {
  const directory = await makeTempDir();
  try {
    const encryptedPath = path.join(directory, 'bad.json');
    await fs.writeFile(encryptedPath, 'this is not base64!', 'utf8');
    await assert.rejects(
      () => decryptEnv({ envKey: KEY_AES_256, cipher: 'aes-256-cbc', encryptedPath }),
      /Failed to decode encrypted payload: encrypted file is not valid base64/
    );
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('rejects a payload that is not a JSON object', async () => {
  const directory = await makeTempDir();
  try {
    const encryptedPath = path.join(directory, 'string.json');
    await fs.writeFile(
      encryptedPath,
      Buffer.from(JSON.stringify('hello'), 'utf8').toString('base64'),
      'utf8'
    );
    await assert.rejects(
      () => decryptEnv({ envKey: KEY_AES_256, cipher: 'aes-256-cbc', encryptedPath }),
      /expected a JSON object/
    );
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('reports a missing encrypted file with a helpful hint', async () => {
  const directory = await makeTempDir();
  try {
    await assert.rejects(
      () =>
        decryptEnv({
          envKey: KEY_AES_256,
          cipher: 'aes-256-cbc',
          encryptedPath: path.join(directory, 'missing.encrypted')
        }),
      /Encrypted file not found.*php artisan env:encrypt/
    );
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('rejects plaintext that is not valid UTF-8', async () => {
  await expectDecryptFailure(
    buildCbcPayload(Buffer.from([0xff, 0xfe, 0xfd]), KEY_AES_256),
    'aes-256-cbc',
    /not valid UTF-8/
  );
});

test('passes through plaintext that is not PHP serialized', async () => {
  const directory = await makeTempDir();
  try {
    const encryptedPath = await writePayload(
      directory,
      buildCbcPayload(Buffer.from('APP_ENV=local\n'), KEY_AES_256)
    );
    const result = await decryptEnv({
      envKey: KEY_AES_256,
      cipher: 'aes-256-cbc',
      encryptedPath
    });
    assert.equal(result.contents, 'APP_ENV=local\n');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('removes a valid PHP serialized wrapper', async () => {
  const directory = await makeTempDir();
  try {
    const encryptedPath = await writePayload(
      directory,
      buildCbcPayload(Buffer.from('s:13:"APP_ENV=local";'), KEY_AES_256)
    );
    const result = await decryptEnv({
      envKey: KEY_AES_256,
      cipher: 'aes-256-cbc',
      encryptedPath
    });
    assert.equal(result.contents, 'APP_ENV=local');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('creates parent directories for the output file', async () => {
  const directory = await makeTempDir();
  try {
    const outputPath = path.join(directory, 'nested', 'deeper', '.env');
    await writeEnvFile(outputPath, 'APP_ENV=local\n');
    assert.equal(await fs.readFile(outputPath, 'utf8'), 'APP_ENV=local\n');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('tightens the permissions of an existing output file', async () => {
  const directory = await makeTempDir();
  try {
    const outputPath = path.join(directory, '.env');
    await fs.writeFile(outputPath, 'old', { mode: 0o644 });
    await writeEnvFile(outputPath, 'new');

    assert.equal(await fs.readFile(outputPath, 'utf8'), 'new');
    if (process.platform !== 'win32') {
      assert.equal((await fs.stat(outputPath)).mode & 0o777, 0o600);
    }
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('leaves no temporary files behind', async () => {
  const directory = await makeTempDir();
  try {
    await writeEnvFile(path.join(directory, '.env'), 'APP_ENV=local\n');
    assert.deepEqual(await fs.readdir(directory), ['.env']);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('reports a clear error and cleans up when the write fails', async () => {
  const directory = await makeTempDir();
  try {
    const outputPath = path.join(directory, 'target');
    await fs.mkdir(outputPath);

    await assert.rejects(() => writeEnvFile(outputPath, 'APP_ENV=local\n'), /Failed to write/);
    assert.deepEqual(
      (await fs.readdir(directory)).filter((name) => name.endsWith('.tmp')),
      []
    );
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

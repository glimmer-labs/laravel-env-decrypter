import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  decodeBase64,
  decodeHex,
  getCipherConfig,
  sanitizeLaravelValue,
  verifyMac
} from '../src/utils.js';

test('getCipherConfig accepts mixed case and surrounding whitespace', () => {
  const { cipherName, config } = getCipherConfig(' AES-256-CBC ');
  assert.equal(cipherName, 'aes-256-cbc');
  assert.deepEqual(config, { size: 32, aead: false, ivLength: 16 });
});

test('getCipherConfig lists supported ciphers when given an unknown one', () => {
  assert.throws(
    () => getCipherConfig('rot13'),
    /Unsupported cipher 'rot13'.*aes-128-cbc, aes-256-cbc, aes-128-gcm, aes-256-gcm/
  );
});

test('sanitizeLaravelValue removes a valid PHP serialized wrapper', () => {
  assert.equal(sanitizeLaravelValue('s:13:"APP_ENV=local";'), 'APP_ENV=local');
});

test('sanitizeLaravelValue handles an empty serialized string', () => {
  assert.equal(sanitizeLaravelValue('s:0:"";'), '');
});

test('sanitizeLaravelValue counts bytes rather than characters', () => {
  assert.equal(sanitizeLaravelValue('s:6:"héllo";'), 'héllo');
});

test('sanitizeLaravelValue keeps embedded quotes and delimiters', () => {
  assert.equal(sanitizeLaravelValue('s:8:"foo";bar";'), 'foo";bar');
});

test('sanitizeLaravelValue leaves plaintext untouched', () => {
  assert.equal(sanitizeLaravelValue('APP_ENV=local\n'), 'APP_ENV=local\n');
});

test('sanitizeLaravelValue rejects a length mismatch', () => {
  assert.throws(() => sanitizeLaravelValue('s:5:"hello!";'), /length mismatch.*5 bytes.*6/);
});

test('sanitizeLaravelValue rejects a missing closing delimiter', () => {
  assert.throws(() => sanitizeLaravelValue('s:5:"hello'), /Missing closing/);
});

test('decodeBase64 rejects invalid input', () => {
  assert.throws(() => decodeBase64('not base64!', 'iv'), /iv is not valid base64/);
  assert.throws(() => decodeBase64('', 'iv'), /iv is not valid base64/);
});

test('decodeBase64 accepts standard padded input', () => {
  assert.equal(decodeBase64('aGVsbG8=', 'value').toString('utf8'), 'hello');
});

test('decodeHex rejects odd-length and non-hex input', () => {
  assert.throws(() => decodeHex('abc', 'mac'), /mac is not valid hexadecimal/);
  assert.throws(() => decodeHex('zz', 'mac'), /mac is not valid hexadecimal/);
});

test('verifyMac accepts a correct MAC and rejects a wrong one', () => {
  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(16).toString('base64');
  const value = crypto.randomBytes(32).toString('base64');
  const mac = crypto
    .createHmac('sha256', key)
    .update(iv + value)
    .digest('hex');

  assert.doesNotThrow(() => verifyMac(iv, value, mac, key));

  const tampered = (mac[0] === '0' ? '1' : '0') + mac.slice(1);
  assert.throws(() => verifyMac(iv, value, tampered, key), /MAC verification failed/);
});

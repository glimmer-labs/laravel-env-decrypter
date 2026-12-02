# laravel-env-decrypter

A dependency-free GitHub Action that decrypts a Laravel `env:encrypt` payload with Node's
built-in `crypto`. No PHP, no Composer, no runtime dependencies.

## Usage

```yaml
permissions:
  contents: read

steps:
  - uses: actions/checkout@v7

  - name: Decrypt env
    id: env
    uses: glimmer-labs/laravel-env-decrypter@v1
    with:
      env_key: ${{ secrets.ENV_KEY }} # Required; Laravel's `base64:` key
      cipher: aes-256-cbc # Optional
      encrypted_file: .env.encrypted # Optional
      output_file: .env # Optional

  - name: Confirm the file exists
    env:
      ENV_PATH: ${{ steps.env.outputs.env_path }}
    run: test -s "$ENV_PATH"
```

Do **not** add a `cat .env` step: it prints every secret into the workflow log, where it
persists long after the run.

## Inputs

| Input            | Required | Default          | Description                                                               |
| ---------------- | :------: | ---------------- | ------------------------------------------------------------------------- |
| `env_key`        |    ✅    | —                | Laravel `ENV_KEY`, including the `base64:` prefix.                        |
| `cipher`         |          | `aes-256-cbc`    | Cipher used by `php artisan env:encrypt`.                                 |
| `encrypted_file` |          | `.env.encrypted` | Path to the encrypted payload, relative to `GITHUB_WORKSPACE`.            |
| `output_file`    |          | `.env`           | Destination path, relative to `GITHUB_WORKSPACE`. Written with `0600`.    |
| `verify_only`    |          | `false`          | Decrypt and validate without writing `output_file`.                       |
| `expect_sha256`  |          | —                | Optional SHA-256 of the decrypted contents; the step fails on a mismatch. |

## Outputs

| Output     | Description                                                             |
| ---------- | ----------------------------------------------------------------------- |
| `env_path` | Absolute path to the decrypted file. Not set when `verify_only` is set. |

## Supported ciphers

`aes-128-cbc`, `aes-256-cbc`, `aes-128-gcm`, `aes-256-gcm` — the ciphers Laravel's
`env:encrypt` command produces.

- **CBC** payloads are authenticated first with Laravel's SHA-256 HMAC and compared in
  constant time; the MAC is verified _before_ anything is decrypted.
- **GCM** payloads are authenticated by the 16-byte tag shipped in the payload.
- The decrypted value is a PHP serialized string (`s:<bytes>:"…";`). The wrapper is
  removed only when its declared byte length matches the payload exactly.

## Generating the encrypted file

```bash
php artisan env:encrypt                 # writes .env.encrypted, prints ENV_KEY
php artisan env:encrypt --env=staging   # writes .env.staging.encrypted
```

Store the printed `ENV_KEY` as a repository/environment secret. Commit only the
`.env.encrypted` file.

## Verifying a key without writing secrets

Use `verify_only` in a dry-run job (for example, before rotating a key) to prove that a
secret still decrypts without ever placing plaintext on disk:

```yaml
- uses: glimmer-labs/laravel-env-decrypter@v1
  with:
    env_key: ${{ secrets.ENV_KEY }}
    verify_only: true
```

## Pinning the decrypted contents

`expect_sha256` fails the step if the decrypted payload is not the one you expect. It
complements the MAC/tag check by pinning _which_ plaintext you get:

```yaml
- id: env
  uses: glimmer-labs/laravel-env-decrypter@v1
  with:
    env_key: ${{ secrets.ENV_KEY }}
    expect_sha256: 4f3c… # sha256 of the exact decrypted bytes
```

## Security notes

- The output file is created atomically with `0600` permissions, so a crash cannot leave
  a partial `.env` behind and other users on a self-hosted runner cannot read it.
- The action masks `env_key` with `::add-mask::` as a defensive measure.
- If `output_file` lands inside the checkout and is **not** git-ignored, the action emits
  a warning. Never `git add` or upload the workspace after decrypting.
- `encrypted_file` and `output_file` may not be the same path; the action refuses to
  overwrite the ciphertext it was given.
- Paths resolve against `GITHUB_WORKSPACE`, not an arbitrary working directory.
- Rotate `ENV_KEY` and re-encrypt if a decrypted `.env` is ever exposed. Deleting a log
  does not un-leak a secret.

## Troubleshooting

| Symptom                             | Likely cause                                                              |
| ----------------------------------- | ------------------------------------------------------------------------- |
| `MAC verification failed`           | Wrong `env_key` or `cipher`, or the encrypted file was modified.          |
| `env_key must decode to 32 bytes`   | The key belongs to a different cipher (128-bit vs 256-bit).               |
| `Encrypted file not found`          | `encrypted_file` is missing; run `php artisan env:encrypt` and commit it. |
| `Unsupported cipher`                | Use one of the four ciphers listed above.                                 |
| `Decrypted payload length mismatch` | The payload is corrupt or was produced by something other than Laravel.   |

## Requirements

- A GitHub-hosted runner, or a self-hosted runner **v2.327.1 or newer** (the action uses
  the `node24` runtime).
- No runtime dependencies; `dist/` is committed because GitHub Actions executes it
  directly.

## Development

```bash
npm ci
npm run check   # format, lint, typecheck, test, build
```

`npm run check` is what CI runs, plus a `git diff --exit-code -- dist` guard that fails
when source changes were not rebuilt. After editing anything in `src/`, run
`npm run build` and commit `dist/`.

Tests cover byte-exact decryption for all four ciphers, tampered ciphertext and tags,
wrong keys, malformed payloads, output permissions, and the full action interface
(`INPUT_*`, `GITHUB_OUTPUT`).

## License

MIT

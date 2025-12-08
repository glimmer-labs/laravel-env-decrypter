# laravel-env-decrypter

This repository is a reusable Node 24 GitHub Action (implemented in TypeScript) that decrypts a Laravel `./.env.encrypted` file using the built-in `crypto`.

Usage (from another workflow)

```yaml
steps:
  - uses: actions/checkout@v4

  - name: Decrypt env
    uses: your-org/laravel-env-decrypter@v1
    with:
      env_key: ${{ secrets.ENV_KEY }} # Required, your base64-encoded key
      cipher: aes-256-cbc # Optional, default is aes-256-cbc
      encrypted_file: .env.encrypted # Optional, default is .env.encrypted
      output_file: .env # Optional, default is .env

  - name: Show
    run: cat .env
```

Notes
- Default cipher is `aes-256-cbc`, matching Laravel's default.
- Supported ciphers: `aes-128-cbc`, `aes-256-cbc`, `aes-128-gcm`, `aes-256-gcm`.
- CBC payloads are authenticated using the Laravel MAC check; GCM payloads rely on the 16-byte tag included by Laravel.

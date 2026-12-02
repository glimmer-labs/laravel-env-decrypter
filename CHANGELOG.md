# Changelog

All notable changes to this project are documented here. This format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-01

### Added

- `verify_only` input to validate the key, MAC/tag and payload without writing a file.
- `expect_sha256` input to pin the decrypted contents.
- Warning when the output file is inside the repository and not git-ignored.
- Helpful errors for missing/forbidden encrypted files and authentication failures.

### Changed

- Decrypted files are written atomically with `0600` permissions.
- Missing output directories are created automatically.
- Paths resolve against `GITHUB_WORKSPACE` when it is set.
- Errors are surfaced as GitHub Actions annotations instead of plain log lines.
- `env_key` is masked with `::add-mask::`.
- The PHP serialized wrapper is stripped only when its declared byte length matches.

### Fixed

- The action refuses to overwrite its own encrypted input.
- Invalid base64/hex, wrong IV lengths and invalid UTF-8 now fail with clear messages
  instead of being silently accepted.

### Security

- Test fixtures are pinned byte-exact and cover tampered payloads.
- CI verifies the committed `dist/` matches `src/`.

## [1.0.0] - 2025

### Added

- Initial release: decrypt Laravel `env:encrypt` payloads for `aes-128-cbc`,
  `aes-256-cbc`, `aes-128-gcm` and `aes-256-gcm`.

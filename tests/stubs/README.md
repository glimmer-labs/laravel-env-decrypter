# Test fixtures

These files exist only to test the action. They are **not** secrets:

- `.env.original` is the stock Laravel `.env` (CRLF line endings, as produced by
  `php artisan env:encrypt` on the machine that generated the fixtures).
- `.env.encrypted.*` are that file encrypted with the throwaway keys committed in
  `tests/helpers.ts` for each supported cipher.

Because the keys are public, anyone can decrypt these fixtures. Do not reuse them for a
real environment, and do not put real secrets here.

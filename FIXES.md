# Fixes

## security-product review, round 1 — 2026-12-08

### B1 — stack exhaustion at a documented `--max-depth`

- Lowered `MAX_DEPTH_CEILING` from 4096 to 256. On Node.js 24 the recursive
  syntax and typing passes exhaust the default stack at roughly 2300 nested
  forms, so the new ceiling keeps a wide margin and every accepted depth is
  actually checkable.
- Added `src/recursion.ts`, an explicit recursion budget shared by
  `parseType`, `parseTerm`, `check` and `infer`. Library callers that build
  syntax trees directly now get `E_DEPTH_LIMIT` instead of a `RangeError`.
- Made `sameType` and `formatType` iterative, removing the remaining
  type-depth recursion.
- Updated `README.md`, `SECURITY.md`, `BUILD.md` and the CLI help text.
- Added depth-safety tests: a 255-level matched theorem is accepted at
  `--max-depth 256`, 256 levels is rejected with `E_DEPTH_LIMIT`, and direct
  `parseTerm`/`check` calls on 2000-level trees throw `E_DEPTH_LIMIT`.

Verification:

```console
npm ci
npm run build
npm test
# 77 tests, 77 pass, 0 fail

node dist/src/cli.js --json --max-depth 256 deep-ok.proof
# exit 0, {"ok":true,"diagnostics":[]}, empty stderr

node dist/src/cli.js --json --max-depth 256 deep-too.proof
# exit 1, E_DEPTH_LIMIT in parseable JSON, empty stderr
```

### Non-blocking findings

- Strip a leading UTF-8 BOM in `readAll` so BOM-prefixed scripts start at 1:1.
- Escape C0/C1 control characters in diagnostic messages and CLI text output
  so hostile proofs cannot inject terminal escape sequences.
- Corrected the `npm pack` description in `BUILD.md`.
- Pinned `actions/checkout` and `actions/setup-node` to commit SHAs in CI.

Verification: the same `npm test` run covers the BOM, control-character and
depth regressions; `npm run typecheck` exits 0.

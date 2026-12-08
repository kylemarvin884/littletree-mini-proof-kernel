# Contributing

Thanks for considering a change. This project values small, auditable code over
feature coverage.

## Setup

```console
npm ci
npm run build
npm test
```

Requires Node.js 20 or newer. `npm test` builds first, then runs the compiled
`node:test` suites in `dist/test/`.

## Working on the kernel

- `src/sexpr.ts` — reader; keep it iterative and position-accurate.
- `src/ast.ts` — syntax and identifiers; parsing never type-checks.
- `src/checker.ts` — typing rules; each rule must stay within the documented
  error vocabulary.
- `src/kernel.ts` — directive sequencing, lemma registration, diagnostics.
- `src/cli.ts` — arguments, output and exit codes; keep text and JSON output
  byte-deterministic.
- `src/diagnostics.ts` — the ten stable error codes. Adding a code is a public
  API change and requires a `CHANGELOG.md` entry, README documentation, an
  example if practical, and tests.

## Rules of the kernel

- Soundness first: a proof must never be accepted unless every rule holds.
- Diagnostics must carry a stable code plus 1-based line and column. Prefer the
  position of the offending term or name over the position of the whole form.
- No runtime dependencies, no network access, no telemetry, no environment
  variables.
- Every new behavior needs a deterministic test. Tests must run offline and must
  not depend on absolute paths.
- Keep the language monomorphic and first-order. Dependent types, universes,
  recursion/induction and normalization are explicit non-goals.

## Adding a fixture

- Valid proofs go in `examples/valid/`, invalid proofs in `examples/invalid/`.
  Invalid fixtures are expected to produce exactly one diagnostic; the mapping
  from file to code and position lives in `test/kernel.test.ts`.
- Comments in fixtures explain the intended mistake.

## Style

TypeScript strict mode, CommonJS output, no formatting dependency. Match the
surrounding style, keep functions focused, and document interfaces rather than
implementations. Run `npm run typecheck` before sending a change.

## Commits and changelog

Use short imperative commit subjects. Record user-visible changes under the
`Unreleased` heading in `CHANGELOG.md`; the release step renames that heading.

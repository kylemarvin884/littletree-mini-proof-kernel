# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Lowered the reader nesting ceiling from 4096 to 256 and added an explicit
  recursion budget to the syntax and typing passes, so `--max-depth` values the
  checker accepts can no longer exhaust the JavaScript stack. Deep input now
  always produces `E_DEPTH_LIMIT` and a parseable `--json` report.
- Stripped a leading UTF-8 BOM before reading, so BOM-prefixed scripts start at
  1:1 instead of failing with `E_PARSE`.
- Escaped control characters in diagnostic messages and CLI text output to
  prevent terminal escape injection from hostile proof scripts.

### Changed

- Pinned the GitHub Actions used by CI to commit SHAs.

## [1.0.0] - 2026-12-08

### Added

- S-expression reader with 1-based line/column positions, `;` comments and a
  configurable nesting limit reported as `E_DEPTH_LIMIT`.
- Types `(-> A B)`, `(and A B)`, `(or A B)`, `Unit`, `Void` and `(atom p)`.
- Terms for variables, lambda abstraction and application, pairs and
  projections, injections and `case`, `(tt)` and `absurd`.
- Top-level `(atom p)`, `(theorem name type proof)` and `(check name)` forms,
  with accepted theorems reusable as lemmas.
- Bidirectional type checking with ten stable error codes.
- CLI with text diagnostics, `--json` output, `--max-depth`, `--help`, and exit
  codes `0` (accepted), `1` (rejected), `2` (usage or I/O error).
- Six valid example proofs plus a lemma-reuse proof, and eight invalid proofs
  covering each error family.
- Deterministic `node:test` suite (reader, checker, program driver, CLI),
  GitHub Actions CI on Node.js 20, 22 and 24, and repository documentation.

# Mini Proof Kernel

**A tiny, offline proof checker that decides whether a propositional-logic proof written as S-expressions is valid.**

`mini-proof` reads a proof script, type-checks every theorem with a bidirectional
kernel built on the Curry–Howard correspondence for the monotone simply typed
lambda calculus, and reports the first-class result as a stable error code with
`file:line:column`. It has **zero runtime dependencies** and needs no network
access, so it runs the same on a laptop, in a container, or in CI.

```console
$ mini-proof examples/valid/and-comm.proof
ok: proof script verified

$ mini-proof examples/invalid/fst-non-pair.proof
examples/invalid/fst-non-pair.proof:4:5: E_EXPECTED_PAIR: fst requires a conjunction, but the argument has type p
```

## Why it exists

Proof assistants are powerful but large, and most proofs published in blog posts
or forum threads are natural language that no machine can check. This project is
the opposite extreme: a kernel small enough to read in one sitting that answers a
single question mechanically — *does this proof script follow the rules?*

It is a teaching reference for logic and programming-languages courses, a
readable model of how Curry–Howard type checking works, and a small CI gate for
proof scripts. It deliberately does **not** verify any public mathematical claim;
it only accepts or rejects proofs written in the format documented below.

## Features

- S-expression reader with 1-based line/column positions, `;` comments and a
  configurable nesting limit that fails with `E_DEPTH_LIMIT` instead of
  overflowing the stack.
- Types: `(-> A B)`, `(and A B)`, `(or A B)`, `Unit`, `Void`, `(atom p)`.
- Terms: variables, `lam`, `app`, `pair`, `fst`, `snd`, `inl`, `inr`, `case`,
  `tt`, `absurd`.
- Top-level `(atom p)`, `(theorem name type proof)` and `(check name)` forms.
  Checked theorems become reusable lemmas; a theorem whose proof fails is never
  registered.
- Bidirectional type checking with ten stable error codes.
- CLI with human-readable diagnostics, `--json` for scripts and CI, and
  `--max-depth` for hostile input.
- Six+ valid proofs and eight deliberately broken proofs with asserted codes and
  positions.

## Install

Requirements: Node.js 20 or newer (tested on 24), npm. From a checkout of this
repository:

```console
npm ci
npm run build
```

There are no runtime dependencies. `typescript` and `@types/node` are the only
development dependencies, pinned exactly in `package-lock.json`.

## Quickstart

```console
$ npm run build
$ node dist/src/cli.js examples/valid/and-comm.proof
ok: proof script verified

$ node dist/src/cli.js examples/valid/distribution.proof --json
{
  "ok": true,
  "diagnostics": []
}

$ node dist/src/cli.js examples/invalid/branch-mismatch.proof; echo "exit=$?"
examples/invalid/branch-mismatch.proof:4:5: E_BRANCH_MISMATCH: case right branch does not have the expected type p: expected p but found Unit
exit=1
```

Every fixture is listed in [examples/](examples/). Run the whole suite with:

```console
npm test
```

`npm test` builds first and then runs the `node:test` suite against the compiled
output, including the CLI tests that spawn the built binary.

## Usage

```
mini-proof <file> [--json] [--max-depth <n>]
```

| Option | Meaning |
| --- | --- |
| `--json` | Print exactly `{"ok": boolean, "diagnostics": [...]}` on stdout. |
| `--max-depth <n>` | Maximum S-expression nesting depth, `1`–`256` (default `128`). |
| `-h`, `--help` | Print usage and exit 0. |

Exit codes:

| Code | Meaning |
| --- | --- |
| `0` | Every theorem and check in the file was accepted. |
| `1` | At least one diagnostic was reported; stdout carries the diagnostics. |
| `2` | Usage or I/O problem (missing file, unknown option, invalid depth); stderr explains it. |

Diagnostics are written to stdout as one line per problem:

```
file:line:column: CODE: message
```

They are emitted in source order, and the same input always produces the same
bytes on stdout and stderr. With `--json`, `diagnostics[].file` echoes the path
exactly as it was passed on the command line, so avoid absolute paths when
committing CI output.

An empty file or a file containing only comments is accepted with no
diagnostics.

## Language reference

A proof script is a sequence of top-level S-expressions. Whitespace separates
tokens, `;` starts a comment that runs to the end of the line, and parentheses
group. Identifiers match `[A-Za-z_][A-Za-z0-9_'-]*`; the words `Unit`, `Void`,
`->`, `atom`, `and`, `or`, `theorem`, `check`, `lam`, `app`, `pair`, `fst`,
`snd`, `inl`, `inr`, `case`, `tt` and `absurd` are reserved.

### Directives

```lisp
(atom p)                                ; optional, documents a proposition
(theorem identity (-> p p)              ; name, type, proof
  (lam x p x))
(check identity)                        ; re-check an accepted theorem
```

- `(atom p)` is optional documentation: atoms are implicit in type syntax.
  Declaring the same atom twice is allowed.
- `(theorem name type proof)` checks `proof` against `type`. On success the name
  becomes a lemma usable as a constant in later proofs and in `check`.
- `(check name)` re-runs the kernel on a stored theorem. It fails with
  `E_UNKNOWN_THEOREM` when no theorem of that name has been accepted.
- Duplicate theorem names fail with `E_DUPLICATE_THEOREM`; the duplicate proof
  is not checked and the original binding is kept.

### Types

| Syntax | Reading |
| --- | --- |
| `p` or `(atom p)` | atomic proposition `p` |
| `Unit` | truth (⊤) |
| `Void` | falsity (⊥) |
| `(-> A B)` | implication; `A` implies `B` |
| `(and A B)` | conjunction |
| `(or A B)` | disjunction |

Types are structural and monomorphic; there is no subtyping and no type
variable binding. All parentheses for `->`, `and` and `or` are required.

### Terms and typing rules

| Term | Checks against | Meaning (Curry–Howard) |
| --- | --- | --- |
| `x` | its binder's type, or a lemma's type | assumption / lemma |
| `(lam x A e)` | `(-> A B)` where `e : B` | implication introduction |
| `(app f a)` | infers `f : (-> A B)`, checks `a : A`, yields `B` | modus ponens |
| `(pair a b)` | `(and A B)` where `a : A`, `b : B` | conjunction introduction |
| `(fst p)` / `(snd p)` | infers `p : (and A B)`, yields `A` / `B` | conjunction elimination |
| `(inl e)` | `(or A B)` where `e : A` | left injection |
| `(inr e)` | `(or A B)` where `e : B` | right injection |
| `(case e x l y r)` | infers `e : (or A B)`, checks `l : C` with `x : A` and `r : C` with `y : B` | disjunction elimination |
| `tt` or `(tt)` | `Unit` | truth introduction |
| `(absurd e)` | any type, provided `e : Void` | explosion |

Lambda parameters are annotated; the annotation must match the expected domain
exactly. Variable references, `app`, `fst`, `snd` and `tt` are inferred, while
`lam`, `pair`, `inl`, `inr`, `case` and `absurd` are checked against an expected
type. A lambda or injection in a position with no expected type is rejected
with `E_TYPE_MISMATCH`, because the annotation alone does not determine the
resulting type (`inl`/`inr`) or the full function type (`lam`).

Binders are ordinary term variables. A binder shadows a lemma of the same name.

### Error codes

| Code | Raised when |
| --- | --- |
| `E_PARSE` | Malformed S-expression, unterminated list, stray `)`, unknown form, wrong arity, invalid or reserved identifier. |
| `E_DEPTH_LIMIT` | S-expression nesting exceeds `--max-depth`, or a directly constructed syntax tree exceeds the checker's recursion budget. |
| `E_UNBOUND_VAR` | A term variable is neither bound by a binder nor an accepted theorem. |
| `E_TYPE_MISMATCH` | A term does not have the expected type, or a type cannot be inferred without an expected type. |
| `E_EXPECTED_FUNCTION` | The head of an `app` does not have a function type. |
| `E_BRANCH_MISMATCH` | A `case` branch cannot be checked against the expected result type. |
| `E_DUPLICATE_THEOREM` | A theorem name was already accepted. |
| `E_ABSURD_NON_VOID` | The premise of `absurd` does not have type `Void`. |
| `E_UNKNOWN_THEOREM` | `check` names a theorem that was never accepted. |
| `E_EXPECTED_PAIR` | `fst` or `snd` is applied to something that is not a conjunction. |

Duplicate-theorem and unknown-theorem diagnostics point at the theorem name;
term diagnostics point at the offending term or construct.

## Configuration

There are no configuration files and no environment variables. The only knob is
the `--max-depth` CLI flag (default `128`, accepted range `1`–`256`). Library
callers pass the same value as `maxDepth` to `checkProgram(source, { file,
maxDepth })`; an out-of-range value throws `RangeError` before any parsing.

The ceiling is deliberately low: the syntax and typing passes recurse once per
nesting level, and `256` stays far below the depth at which Node.js exhausts its
stack. As a second line of defence, library callers that construct syntax trees
directly and pass them to `parseType`, `parseTerm`, `check` or `infer` receive
`E_DEPTH_LIMIT` from an internal recursion budget instead of a stack overflow.

## Project structure

```
.
├── src/
│   ├── sexpr.ts        reader with positions, comments and depth limit
│   ├── ast.ts          type/term/directive syntax and formatting
│   ├── checker.ts      bidirectional typing rules
│   ├── diagnostics.ts  stable error codes and KernelError
│   ├── kernel.ts       program driver and report assembly
│   ├── cli.ts          argument parsing, output, exit codes
│   └── index.ts        public library surface
├── test/
│   ├── kernel.test.ts  reader, checker and program-level tests
│   └── cli.test.ts     exit codes, text/JSON output, usage errors
├── examples/
│   ├── valid/          accepted proofs (including lemma reuse)
│   └── invalid/        rejected proofs, one per error family
├── .github/workflows/ci.yml
├── BUILD.md            commands used to verify this repository
├── CONTRIBUTING.md
├── SECURITY.md
└── CHANGELOG.md
```

Library use:

```typescript
import { checkProgram } from 'mini-proof-kernel';

const report = checkProgram(source, { file: 'proof.proof', maxDepth: 128 });
if (!report.ok) {
  for (const diagnostic of report.diagnostics) {
    console.error(`${diagnostic.file}:${diagnostic.line}:${diagnostic.column} ${diagnostic.code}`);
  }
}
```

## Testing

```console
npm ci
npm test
```

The suite covers the reader (positions, comments, depth limit, malformed input),
every typing rule, lemma reuse and shadowing, duplicate names, continued checking
after a failure, output shape, determinism, and the CLI's exit codes and JSON
contract. It asserts error codes and exact positions, not just success or failure.

`npm run typecheck` runs the compiler without emitting files. CI runs the build,
the type check and the tests on Node.js 20, 22 and 24.

## Limitations

- Monomorphic intuitionistic propositional logic only: no dependent types,
  universes, polymorphism, recursion, induction, or normalization/conversion
  checking. Definitional equality is syntactic.
- No proof search, tactics, interactive mode, editor integration, or web UI. You
  write the proof; the kernel only accepts or rejects it.
- `inl`, `inr`, `pair` and `lam` need an expected type; there is no inference for
  them.
- Proofs are checked relative to this kernel's rules and nothing else. The
  project makes no claim about any theorem, conjecture, or public mathematical
  announcement; it cannot verify natural-language proofs.
- Terminating a proof script is the author's job; the kernel does not implement
  normalization, so non-terminating proofs cannot be written in the first place.
- `--max-depth` is a parser guard, not a memory or time budget.

## License

MIT. See [LICENSE](LICENSE).

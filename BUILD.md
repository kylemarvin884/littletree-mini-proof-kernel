# Build and verification record

This file records the commands used to verify the repository, the observed
results, and the known limitations. All commands were run from the repository
root.

## Environment

| Item | Value |
| --- | --- |
| OS | Windows 10.0.26300 (x64) |
| Node.js | v24.19.0 |
| npm | 11.17.0 |
| Shell | bash |

CI additionally builds and tests on Node.js 20, 22 and 24 (Ubuntu).

## Install and checks

| Command | Result |
| --- | --- |
| `npm ci` | exit 0, 3 packages installed from `package-lock.json` |
| `npm run typecheck` | exit 0, no diagnostics |
| `npm test` | exit 0, 77 tests passed, 0 failed (10 suites) |

`npm test` runs `npm run build` first, so a successful test run also proves the
TypeScript build works. The compiled output lands in `dist/src/` and
`dist/test/`; TypeScript declaration files are emitted as well.

Test summary reported by `node:test`:

```
ℹ tests 77
ℹ suites 10
ℹ pass 77
ℹ fail 0
ℹ duration_ms ~2200
```

## Quickstart and fixture checks

```console
$ node dist/src/cli.js examples/valid/and-comm.proof
ok: proof script verified
$ echo $?
0
```

Every valid fixture exits 0:

| Fixture | Exit |
| --- | --- |
| `examples/valid/and-comm.proof` | 0 |
| `examples/valid/curry.proof` | 0 |
| `examples/valid/distribution.proof` | 0 |
| `examples/valid/double-neg-intro.proof` | 0 |
| `examples/valid/lemma-reuse.proof` | 0 |
| `examples/valid/or-comm.proof` | 0 |
| `examples/valid/uncurry.proof` | 0 |

Every invalid fixture exits 1 and reports the expected code:

| Fixture | Exit | Code |
| --- | --- | --- |
| `examples/invalid/absurd-non-void.proof` | 1 | `E_ABSURD_NON_VOID` |
| `examples/invalid/apply-non-function.proof` | 1 | `E_EXPECTED_FUNCTION` |
| `examples/invalid/branch-mismatch.proof` | 1 | `E_BRANCH_MISMATCH` |
| `examples/invalid/duplicate-theorem.proof` | 1 | `E_DUPLICATE_THEOREM` |
| `examples/invalid/fst-non-pair.proof` | 1 | `E_EXPECTED_PAIR` |
| `examples/invalid/type-mismatch.proof` | 1 | `E_TYPE_MISMATCH` |
| `examples/invalid/unbound-variable.proof` | 1 | `E_UNBOUND_VAR` |
| `examples/invalid/unknown-theorem.proof` | 1 | `E_UNKNOWN_THEOREM` |

Sample text diagnostic:

```
examples/invalid/branch-mismatch.proof:4:5: E_BRANCH_MISMATCH: case right branch does not have the expected type p: expected p but found Unit
```

## JSON contract

```console
$ node dist/src/cli.js --json examples/invalid/unknown-theorem.proof | jq -c .
{"ok":false,"diagnostics":[{"code":"E_UNKNOWN_THEOREM","message":"unknown theorem 'missing'","file":"examples/invalid/unknown-theorem.proof","line":2,"column":8}]}
```

The process exits 1 while still printing valid JSON. `jq` parsed it without
error, and the object has exactly the keys `ok` and `diagnostics`.

## Determinism

Two consecutive runs of the same input produced identical output:

```console
$ node dist/src/cli.js --json examples/invalid/branch-mismatch.proof | sha256sum
09e0107921fa3a6723a38e764a52d40e9e3db829583528dd716b76ff00be4e9b
$ node dist/src/cli.js --json examples/invalid/branch-mismatch.proof | sha256sum
09e0107921fa3a6723a38e764a52d40e9e3db829583528dd716b76ff00be4e9b
```

## Edge cases

| Check | Result |
| --- | --- |
| Missing file (`node dist/src/cli.js missing-file.proof`) | exit 2, stderr `mini-proof: cannot read 'missing-file.proof' (ENOENT)` |
| Empty file (temporary file) | exit 0, `ok: proof script verified` |
| 40 nested forms with `--max-depth 8` | exit 1, `<file>:1:9: E_DEPTH_LIMIT: nesting depth exceeds the maximum of 8` |
| 255-level matched theorem with `--max-depth 256` | exit 0, `{"ok":true,"diagnostics":[]}` |
| 256-level matched theorem with `--max-depth 256` | exit 1, `E_DEPTH_LIMIT` in parseable JSON, empty stderr |
| `--help` | exit 0, usage printed |
| `--max-depth 0`, `--max-depth abc`, `--max-depth 257`, `--max-depth 4097` | exit 2, usage error |
| `npm pack --dry-run` | tarball contains compiled `dist/src`, `examples`, `README.md` and `LICENSE`; source is not shipped |

The depth test writes its input to a temporary file; the path is not committed.

## Known limitations

- The local verification above ran on Node.js 24 / Windows. The GitHub Actions
  workflow targets Node.js 20, 22 and 24 on Ubuntu but has not been executed in
  this environment.
- `--max-depth` is capped at 256 because downstream syntax and typing passes
  are recursive. The ceiling was chosen well below the depth at which Node.js
  exhausts its default stack (roughly 2300 nested forms on Node.js 24), and the
  recursive passes also enforce an internal recursion budget. Library callers
  receive a `RangeError` for values outside `1..256`; the CLI reports a usage
  error and exits 2.
- The kernel implements monomorphic intuitionistic propositional logic only.
  Dependent types, universes, polymorphism, recursion/induction and
  normalization/conversion checking are out of scope, as is any claim about
  public mathematical results.
- `inl`, `inr`, `pair`, `lam`, `case` and `absurd` require an expected type;
  they are rejected with `E_TYPE_MISMATCH` where inference is impossible.
- Diagnostics and JSON keys are English-only and are part of the stable
  interface.
- No benchmark is claimed; the project is a correctness-first teaching kernel.

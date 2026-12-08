# Review round 2, attempt 0: Security, privacy, and product quality

- Verdict: **FAIL**
- Lens: `security-product`
- Model: `opencode-go/deepseek-v4.1-flash`
- Date: 2026-12-08T09:38:10.187Z
- Policy OK: yes

## Summary

独立复核在干净副本中执行 npm ci（3 个包）、npm run typecheck 与 npm test，68 个测试全部通过；7 个合法样例均退出 0，8 个非法样例均退出 1 且错误码/行列号与测试一致，--json 可解析且两次运行 sha256 相同；npm ls --omit=dev 为空，依赖仅为 dev 的 typescript/@types/node（及其 undici-types），许可证为 Apache-2.0/MIT，未发现密钥、个人数据、网络请求、eval/子进程、反序列化或路径遍历问题，政策检查通过。但发现一个阻塞性健壮性/文档缺陷：在文档允许的 --max-depth 4096 下，一个约 2200 层嵌套箭头与匹配 lambda 的合法定理会使 checkProgram 抛出未捕获的 RangeError（Maximum call stack size exceeded），CLI 只向 stderr 打印 Node 栈（含绝对路径）、stdout（含 --json）为空并退出 1，违反 README/SECURITY 关于 E_DEPTH_LIMIT 不会栈溢出的说明及 {ok,diagnostics} JSON 契约；现有测试只覆盖 400 层且提前 E_PARSE，未覆盖匹配深度的递归。非阻塞问题包括文本诊断未转义控制字符（可注入 ANSI 转义）、UTF-8 BOM 未剥离、BUILD.md 对 npm pack 内容描述不准确，以及 CI action 未按 SHA 固定。

## Tests

- `cp -r src test examples .github package.json package-lock.json tsconfig.json README.md LICENSE SECURITY.md CONTRIBUTING.md CHANGELOG.md BUILD.md "$TEMP/mp-review2/" && cd "$TEMP/mp-review2" && npm ci --no-audit --no-fund && npm run typecheck && npm test` — **pass**
  
  ```
  added 3 packages; tsc exit 0; tests 68, pass 68, fail 0
  ```
- `cd "$TEMP/mp-review2" && for f in examples/valid/*.proof; do node dist/src/cli.js "$f"; done` — **pass**
  
  ```
  7/7 exit 0; stdout 'ok: proof script verified'
  ```
- `cd "$TEMP/mp-review2" && for f in examples/invalid/*.proof; do node dist/src/cli.js "$f"; done` — **pass**
  
  ```
  8/8 exit 1; e.g. examples/invalid/fst-non-pair.proof:4:5: E_EXPECTED_PAIR
  ```
- `cd "$TEMP/mp-review2" && for i in 1 2; do node dist/src/cli.js --json examples/invalid/branch-mismatch.proof | sha256sum; done` — **pass**
  
  ```
  both runs: 09e0107921fa3a6723a38e764a52d40e9e3db829583528dd716b76ff00be4e9b
  ```
- `cd "$TEMP/mp-review2" && node dist/src/cli.js --json --max-depth 4096 chain-2200.proof` — **fail**
  
  ```
  exit 1; stdout 0 bytes; stderr: RangeError: Maximum call stack size exceeded
  ```
- `cd "$TEMP/mp-review2" && npm ls --omit=dev` — **pass**
  
  ```
  └── (empty)
  ```
- `cd "$TEMP/mp-review2" && npm pack --dry-run` — **pass**
  
  ```
  32 files; includes LICENSE, dist/src, examples
  ```
- `cd "$TEMP/mp-review2" && node fuzz.js` — **pass**
  
  ```
  fuzz crashes: 0 (5,000 random inputs, maxDepth 64)
  ```
- `cd "$TEMP/mp-review2" && node dist/src/cli.js bom.proof` — **fail**
  
  ```
  bom.proof:1:1: E_PARSE: a top-level form must be a list; valid BOM-prefixed script rejected
  ```
- `cd "$TEMP/mp-review2" && node dist/src/cli.js evil2.proof | od -c` — **fail**
  
  ```
  stdout contains raw ESC [31m sequences from the atom value
  ```
- `cd "$TEMP/mp-consumer" && ./node_modules/.bin/mini-proof and-comm.proof` — **pass**
  
  ```
  ok: proof script verified; exit 0
  ```

## Blocking findings

### B1 [medium] src/sexpr.ts

- Issue: MAX_DEPTH_CEILING = 4096 is accepted, but parseType/parseTerm/check/infer/sameType recurse once per nesting level and exhaust the JavaScript stack well before that. A syntactically valid theorem with 2200 nested (-> p ...) and matching lambdas (depth 2201 < 4096) makes checkProgram throw an uncaught RangeError: Maximum call stack size exceeded from check/withBinding. The CLI prints a Node stack trace (including an absolute install path) to stderr, writes 0 bytes to stdout even with --json, and exits 1. This contradicts README's 'configurable nesting limit that fails with E_DEPTH_LIMIT instead of overflowing the stack', SECURITY.md's design boundary, the {ok,diagnostics} JSON contract, and checkProgram's 'Never throws for bad input' comment. The 68-test suite only exercises a 400-deep input that fails early with E_PARSE, so the matched-depth recursion is untested.
- Required fix: Enforce an explicit recursion budget in parseType/parseTerm/check/infer/sameType that throws E_DEPTH_LIMIT before stack exhaustion (or make those passes iterative), or lower MAX_DEPTH_CEILING to a value verified safe on Node 20/22/24. Update README/SECURITY/BUILD/--help, and add a regression test with a matched nested-lambda theorem at the maximum accepted depth asserting no uncaught exception and parseable --json output.

## Non-blocking findings

- src/ast.ts: Unknown term/type/directive names and invalid identifier atoms are interpolated raw into text diagnostics, and the CLI echoes the file path raw. A hostile proof containing ESC sequences injects ANSI control codes into stdout (verified with evil2.proof/evil3.proof); JSON output escapes them. Sanitize non-printable characters in diagnostic messages or reject them in the reader.
- src/sexpr.ts: A leading UTF-8 BOM is treated as an atom, so a BOM-prefixed valid script is rejected with E_PARSE at 1:1 (verified with bom.proof). Strip a leading U+FEFF before reading.
- BUILD.md: Says npm pack --dry-run ships 'source and examples only'; the 32-file tarball actually contains compiled dist/src (plus examples, README, LICENSE), not src. Correct the wording.
- .github/workflows/ci.yml: actions/checkout@v4 and actions/setup-node@v4 are pinned to mutable major tags, not commit SHAs; pin them to commit SHAs for supply-chain hardening.

## Checked

- Read src/sexpr.ts, src/ast.ts, src/checker.ts, src/kernel.ts, src/cli.ts, src/index.ts, src/diagnostics.ts
- Read test/kernel.test.ts and test/cli.test.ts; all 7 valid and 8 invalid fixtures
- Read package.json, package-lock.json, tsconfig.json, .github/workflows/ci.yml, .gitignore
- Read README.md, SECURITY.md, BUILD.md, CONTRIBUTING.md, CHANGELOG.md, LICENSE
- Verified clean-copy npm ci/typecheck/test (68/68), CLI exit codes and diagnostics, JSON shape and determinism, and npm pack/consumer install
- Ran npm ls --omit=dev; confirmed zero runtime dependencies and permissive dev-dependency licenses
- Scanned for secrets, private keys, personal data, absolute paths, network/SSRF, eval/child_process, and deserialization; none in product files
- Fuzzed 5,000 random inputs at maxDepth 64; tested depth limits, BOM, control characters, EISDIR, missing files, and unknown/invalid options

## Raw review output

```text
<<<LITTLETREE_REVIEW>>>
{
  "verdict": "fail",
  "summary": "独立复核在干净副本中执行 npm ci（3 个包）、npm run typecheck 与 npm test，68 个测试全部通过；7 个合法样例均退出 0，8 个非法样例均退出 1 且错误码/行列号与测试一致，--json 可解析且两次运行 sha256 相同；npm ls --omit=dev 为空，依赖仅为 dev 的 typescript/@types/node（及其 undici-types），许可证为 Apache-2.0/MIT，未发现密钥、个人数据、网络请求、eval/子进程、反序列化或路径遍历问题，政策检查通过。但发现一个阻塞性健壮性/文档缺陷：在文档允许的 --max-depth 4096 下，一个约 2200 层嵌套箭头与匹配 lambda 的合法定理会使 checkProgram 抛出未捕获的 RangeError（Maximum call stack size exceeded），CLI 只向 stderr 打印 Node 栈（含绝对路径）、stdout（含 --json）为空并退出 1，违反 README/SECURITY 关于 E_DEPTH_LIMIT 不会栈溢出的说明及 {ok,diagnostics} JSON 契约；现有测试只覆盖 400 层且提前 E_PARSE，未覆盖匹配深度的递归。非阻塞问题包括文本诊断未转义控制字符（可注入 ANSI 转义）、UTF-8 BOM 未剥离、BUILD.md 对 npm pack 内容描述不准确，以及 CI action 未按 SHA 固定。",
  "tests": [
    {
      "command": "cp -r src test examples .github package.json package-lock.json tsconfig.json README.md LICENSE SECURITY.md CONTRIBUTING.md CHANGELOG.md BUILD.md \"$TEMP/mp-review2/\" && cd \"$TEMP/mp-review2\" && npm ci --no-audit --no-fund && npm run typecheck && npm test",
      "status": "pass",
      "output": "added 3 packages; tsc exit 0; tests 68, pass 68, fail 0"
    },
    {
      "command": "cd \"$TEMP/mp-review2\" && for f in examples/valid/*.proof; do node dist/src/cli.js \"$f\"; done",
      "status": "pass",
      "output": "7/7 exit 0; stdout 'ok: proof script verified'"
    },
    {
      "command": "cd \"$TEMP/mp-review2\" && for f in examples/invalid/*.proof; do node dist/src/cli.js \"$f\"; done",
      "status": "pass",
      "output": "8/8 exit 1; e.g. examples/invalid/fst-non-pair.proof:4:5: E_EXPECTED_PAIR"
    },
    {
      "command": "cd \"$TEMP/mp-review2\" && for i in 1 2; do node dist/src/cli.js --json examples/invalid/branch-mismatch.proof | sha256sum; done",
      "status": "pass",
      "output": "both runs: 09e0107921fa3a6723a38e764a52d40e9e3db829583528dd716b76ff00be4e9b"
    },
    {
      "command": "cd \"$TEMP/mp-review2\" && node dist/src/cli.js --json --max-depth 4096 chain-2200.proof",
      "status": "fail",
      "output": "exit 1; stdout 0 bytes; stderr: RangeError: Maximum call stack size exceeded"
    },
    {
      "command": "cd \"$TEMP/mp-review2\" && npm ls --omit=dev",
      "status": "pass",
      "output": "└── (empty)"
    },
    {
      "command": "cd \"$TEMP/mp-review2\" && npm pack --dry-run",
      "status": "pass",
      "output": "32 files; includes LICENSE, dist/src, examples"
    },
    {
      "command": "cd \"$TEMP/mp-review2\" && node fuzz.js",
      "status": "pass",
      "output": "fuzz crashes: 0 (5,000 random inputs, maxDepth 64)"
    },
    {
      "command": "cd \"$TEMP/mp-review2\" && node dist/src/cli.js bom.proof",
      "status": "fail",
      "output": "bom.proof:1:1: E_PARSE: a top-level form must be a list; valid BOM-prefixed script rejected"
    },
    {
      "command": "cd \"$TEMP/mp-review2\" && node dist/src/cli.js evil2.proof | od -c",
      "status": "fail",
      "output": "stdout contains raw ESC [31m sequences from the atom value"
    },
    {
      "command": "cd \"$TEMP/mp-consumer\" && ./node_modules/.bin/mini-proof and-comm.proof",
      "status": "pass",
      "output": "ok: proof script verified; exit 0"
    }
  ],
  "blocking": [
    {
      "id": "B1",
      "severity": "medium",
      "file": "src/sexpr.ts",
      "issue": "MAX_DEPTH_CEILING = 4096 is accepted, but parseType/parseTerm/check/infer/sameType recurse once per nesting level and exhaust the JavaScript stack well before that. A syntactically valid theorem with 2200 nested (-> p ...) and matching lambdas (depth 2201 < 4096) makes checkProgram throw an uncaught RangeError: Maximum call stack size exceeded from check/withBinding. The CLI prints a Node stack trace (including an absolute install path) to stderr, writes 0 bytes to stdout even with --json, and exits 1. This contradicts README's 'configurable nesting limit that fails with E_DEPTH_LIMIT instead of overflowing the stack', SECURITY.md's design boundary, the {ok,diagnostics} JSON contract, and checkProgram's 'Never throws for bad input' comment. The 68-test suite only exercises a 400-deep input that fails early with E_PARSE, so the matched-depth recursion is untested.",
      "fix": "Enforce an explicit recursion budget in parseType/parseTerm/check/infer/sameType that throws E_DEPTH_LIMIT before stack exhaustion (or make those passes iterative), or lower MAX_DEPTH_CEILING to a value verified safe on Node 20/22/24. Update README/SECURITY/BUILD/--help, and add a regression test with a matched nested-lambda theorem at the maximum accepted depth asserting no uncaught exception and parseable --json output."
    }
  ],
  "non_blocking": [
    {
      "file": "src/ast.ts",
      "issue": "Unknown term/type/directive names and invalid identifier atoms are interpolated raw into text diagnostics, and the CLI echoes the file path raw. A hostile proof containing ESC sequences injects ANSI control codes into stdout (verified with evil2.proof/evil3.proof); JSON output escapes them. Sanitize non-printable characters in diagnostic messages or reject them in the reader."
    },
    {
      "file": "src/sexpr.ts",
      "issue": "A leading UTF-8 BOM is treated as an atom, so a BOM-prefixed valid script is rejected with E_PARSE at 1:1 (verified with bom.proof). Strip a leading U+FEFF before reading."
    },
    {
      "file": "BUILD.md",
      "issue": "Says npm pack --dry-run ships 'source and examples only'; the 32-file tarball actually contains compiled dist/src (plus examples, README, LICENSE), not src. Correct the wording."
    },
    {
      "file": ".github/workflows/ci.yml",
      "issue": "actions/checkout@v4 and actions/setup-node@v4 are pinned to mutable major tags, not commit SHAs; pin them to commit SHAs for supply-chain hardening."
    }
  ],
  "checked": [
    "Read src/sexpr.ts, src/ast.ts, src/checker.ts, src/kernel.ts, src/cli.ts, src/index.ts, src/diagnostics.ts",
    "Read test/kernel.test.ts and test/cli.test.ts; all 7 valid and 8 invalid fixtures",
    "Read package.json, package-lock.json, tsconfig.json, .github/workflows/ci.yml, .gitignore",
    "Read README.md, SECURITY.md, BUILD.md, CONTRIBUTING.md, CHANGELOG.md, LICENSE",
    "Verified clean-copy npm ci/typecheck/test (68/68), CLI exit codes and diagnostics, JSON shape and determinism, and npm pack/consumer install",
    "Ran npm ls --omit=dev; confirmed zero runtime dependencies and permissive dev-dependency licenses",
    "Scanned for secrets, private keys, personal data, absolute paths, network/SSRF, eval/child_process, and deserialization; none in product files",
    "Fuzzed 5,000 random inputs at maxDepth 64; tested depth limits, BOM, control characters, EISDIR, missing files, and unknown/invalid options"
  ],
  "policy_ok": true
}
<<<END_LITTLETREE_REVIEW>>>

```

# Review round 2, attempt 1: Security, privacy, and product quality

- Verdict: **PASS**
- Lens: `security-product`
- Model: `opencode-go/deepseek-v4.1-flash`
- Date: 2026-12-08T09:56:07.376Z
- Policy OK: yes

## Summary

独立复核未发现阻塞问题，上一轮阻塞项 B1 已被真正修复并经实测确认：MAX_DEPTH_CEILING 降为 256，新增 src/recursion.ts 的 1024 层递归预算，sameType/formatType 改为迭代。在干净临时副本中 npm ci（3 个包）、npm run typecheck、npm test 全部通过（77 tests / 10 suites / 0 fail）；CLI 对 255 层嵌套箭头+匹配 lambda 的定理退出 0 且 --json 可解析，256 层与 2200 层输入退出 1、stdout 为可解析 JSON 中的 E_DEPTH_LIMIT、stderr 为空，不再出现 RangeError 或带绝对路径的 Node 栈；直接构造 1022/5000 层项调用 check、5000 层类型调用 parseType 均得到 E_DEPTH_LIMIT（1022 层合法项被接受），未发现栈溢出路径。7 个合法样例全部退出 0，8 个非法样例全部退出 1 且错误码/行列与测试一致；同一输入两次 --json 的 sha256 均为 09e01079…（与 BUILD.md 记录一致），空文件、纯注释、BOM 文件均被接受。安全与隐私方面：src 仅用 readFileSync 读取命令行给定路径，无网络、子进程、eval、环境变量、遥测或反序列化；未发现密钥、个人信息或绝对路径；npm ls --omit=dev 为空，dev 依赖仅 typescript(Apache-2.0)、@types/node(MIT)、undici-types(MIT)，无 postinstall；CI action 按 SHA 固定且权限为 contents:read；npm pack 共 34 个条目，只含 dist/src、examples、README、LICENSE、package.json，本地 tgz 安装后 bin 与库入口均可运行。README/SECURITY/BUILD/CHANGELOG/FIXES 与实现一致（--max-depth 1–256、退出码、JSON 形状、E_DEPTH_LIMIT、npm pack 内容、77 测试）。仅剩非阻塞细节：控制字符转义未覆盖 Unicode 双向控制符；Lemma.line/column 为未使用字段；CLI 无 -- 选项终结符，无法校验以 - 开头的文件名。Node 20/22 仅由 CI 矩阵覆盖，本机只在 Node 24 实测。

## Tests

- `npm ci --no-audit --no-fund && npm run typecheck && npm test  (clean temp copy)` — **pass**
  
  ```
  added 3 packages; tsc exit 0; tests 77, suites 10, pass 77, fail 0
  ```
- `npm run typecheck; npm test  (project directory)` — **pass**
  
  ```
  tsc exit 0; tests 77, pass 77, fail 0
  ```
- `node dist/src/cli.js --json --max-depth 256 <tmp>/d255.proof` — **pass**
  
  ```
  exit 0; {"ok":true,"diagnostics":[]}; stderr empty
  ```
- `node dist/src/cli.js --json --max-depth 256 <tmp>/d256.proof` — **pass**
  
  ```
  exit 1; E_DEPTH_LIMIT at 1:1545; parseable JSON; stderr empty
  ```
- `node dist/src/cli.js --json --max-depth 256 <tmp>/d2200.proof` — **pass**
  
  ```
  exit 1; E_DEPTH_LIMIT; stderr empty; no RangeError
  ```
- `node -e '<direct check/parseType on 1022/1023/5000-deep constructed trees>'` — **pass**
  
  ```
  check 1022 ACCEPTED; 1023 and 5000 -> E_DEPTH_LIMIT; parseType 5000 -> E_DEPTH_LIMIT
  ```
- `for f in examples/valid/*.proof; do node dist/src/cli.js "$f"; done` — **pass**
  
  ```
  7/7 exit 0
  ```
- `for f in examples/invalid/*.proof; do node dist/src/cli.js "$f"; done` — **pass**
  
  ```
  8/8 exit 1 with expected codes (E_ABSURD_NON_VOID, E_EXPECTED_FUNCTION, E_BRANCH_MISMATCH, E_DUPLICATE_THEOREM, E_EXPECTED_PAIR, E_TYPE_MISMATCH, E_UNBOUND_VAR, E_UNKNOWN_THEOREM)
  ```
- `node dist/src/cli.js --json examples/invalid/branch-mismatch.proof | sha256sum (twice)` — **pass**
  
  ```
  both runs 09e0107921fa3a6723a38e764a52d40e9e3db829583528dd716b76ff00be4e9b
  ```
- `npm ls --omit=dev; npm ls --all` — **pass**
  
  ```
  omit=dev: (empty); all: typescript@5.7.2, @types/node@22.10.2, undici-types@6.20.0
  ```
- `npm pack --dry-run --json; npm install ./mini-proof-kernel-1.0.0.tgz; ./node_modules/.bin/mini-proof ../examples/valid/and-comm.proof` — **pass**
  
  ```
  34 entries (dist/src, examples, README.md, LICENSE, package.json); installed 1 package; bin exit 0 'ok: proof script verified'; library import returns {ok:true}
  ```

## Blocking findings

- none

## Non-blocking findings

- src/diagnostics.ts: sanitizeMessage escapes C0/C1 control characters but leaves Unicode bidi formatting characters (U+202A–U+202E, U+2066–U+2069) and U+2028/U+2029 untouched; a hostile proof atom can visually reorder or spoof a text diagnostic line (no code execution, and --json is unaffected).
- src/checker.ts: Lemma.line and Lemma.column are populated in src/kernel.ts but never read anywhere; dead fields add noise to the public Environment/Lemma type.
- src/cli.ts: Argument parsing has no end-of-options marker (--), so a proof file whose name begins with '-' can never be checked; minor, undocumented usability limitation.

## Checked

- Read all src files (sexpr.ts, ast.ts, checker.ts, kernel.ts, diagnostics.ts, recursion.ts, cli.ts, index.ts) and both test files
- Read package.json, package-lock.json, tsconfig.json, .gitignore, .github/workflows/ci.yml
- Read README.md, SECURITY.md, BUILD.md, FIXES.md, CHANGELOG.md, CONTRIBUTING.md, LICENSE
- Read all 7 valid and 8 invalid example proofs
- Ran npm ci, npm run typecheck, npm test in a clean temp copy (77 tests) and in the project
- Reproduced B1 probes at 255/256/2200 nesting via CLI at --max-depth 256 and default; checked stdout JSON, stderr, exit codes
- Probed direct parseType/parseTerm/check/infer recursion budget with 1022–5000-deep constructed trees
- Ran adversarial soundness probes (wrong inl/inr side, failed-theorem non-registration, lemma type mismatch, absurd premise, case-binding leakage, pair order, void lemma misuse, failed-then-same-name)
- Verified empty/comment-only/BOM inputs, usage errors, --help, invalid --max-depth values
- Verified deterministic JSON bytes and cross-checked BUILD.md sha256
- Grepped src/test/docs for network, child_process, eval, env usage, secrets/key patterns, emails, and absolute paths
- Inspected dependency licenses and lifecycle scripts; npm ls --omit=dev
- Inspected npm pack contents and installed the produced tarball into a consumer directory; ran bin and library entry
- Cross-checked README/SECURITY/BUILD claims against implementation behavior

## Raw review output

```text
<<<LITTLETREE_REVIEW>>>
{
  "verdict": "pass",
  "summary": "独立复核未发现阻塞问题，上一轮阻塞项 B1 已被真正修复并经实测确认：MAX_DEPTH_CEILING 降为 256，新增 src/recursion.ts 的 1024 层递归预算，sameType/formatType 改为迭代。在干净临时副本中 npm ci（3 个包）、npm run typecheck、npm test 全部通过（77 tests / 10 suites / 0 fail）；CLI 对 255 层嵌套箭头+匹配 lambda 的定理退出 0 且 --json 可解析，256 层与 2200 层输入退出 1、stdout 为可解析 JSON 中的 E_DEPTH_LIMIT、stderr 为空，不再出现 RangeError 或带绝对路径的 Node 栈；直接构造 1022/5000 层项调用 check、5000 层类型调用 parseType 均得到 E_DEPTH_LIMIT（1022 层合法项被接受），未发现栈溢出路径。7 个合法样例全部退出 0，8 个非法样例全部退出 1 且错误码/行列与测试一致；同一输入两次 --json 的 sha256 均为 09e01079…（与 BUILD.md 记录一致），空文件、纯注释、BOM 文件均被接受。安全与隐私方面：src 仅用 readFileSync 读取命令行给定路径，无网络、子进程、eval、环境变量、遥测或反序列化；未发现密钥、个人信息或绝对路径；npm ls --omit=dev 为空，dev 依赖仅 typescript(Apache-2.0)、@types/node(MIT)、undici-types(MIT)，无 postinstall；CI action 按 SHA 固定且权限为 contents:read；npm pack 共 34 个条目，只含 dist/src、examples、README、LICENSE、package.json，本地 tgz 安装后 bin 与库入口均可运行。README/SECURITY/BUILD/CHANGELOG/FIXES 与实现一致（--max-depth 1–256、退出码、JSON 形状、E_DEPTH_LIMIT、npm pack 内容、77 测试）。仅剩非阻塞细节：控制字符转义未覆盖 Unicode 双向控制符；Lemma.line/column 为未使用字段；CLI 无 -- 选项终结符，无法校验以 - 开头的文件名。Node 20/22 仅由 CI 矩阵覆盖，本机只在 Node 24 实测。",
  "tests": [
    {
      "command": "npm ci --no-audit --no-fund && npm run typecheck && npm test  (clean temp copy)",
      "status": "pass",
      "output": "added 3 packages; tsc exit 0; tests 77, suites 10, pass 77, fail 0"
    },
    {
      "command": "npm run typecheck; npm test  (project directory)",
      "status": "pass",
      "output": "tsc exit 0; tests 77, pass 77, fail 0"
    },
    {
      "command": "node dist/src/cli.js --json --max-depth 256 <tmp>/d255.proof",
      "status": "pass",
      "output": "exit 0; {\"ok\":true,\"diagnostics\":[]}; stderr empty"
    },
    {
      "command": "node dist/src/cli.js --json --max-depth 256 <tmp>/d256.proof",
      "status": "pass",
      "output": "exit 1; E_DEPTH_LIMIT at 1:1545; parseable JSON; stderr empty"
    },
    {
      "command": "node dist/src/cli.js --json --max-depth 256 <tmp>/d2200.proof",
      "status": "pass",
      "output": "exit 1; E_DEPTH_LIMIT; stderr empty; no RangeError"
    },
    {
      "command": "node -e '<direct check/parseType on 1022/1023/5000-deep constructed trees>'",
      "status": "pass",
      "output": "check 1022 ACCEPTED; 1023 and 5000 -> E_DEPTH_LIMIT; parseType 5000 -> E_DEPTH_LIMIT"
    },
    {
      "command": "for f in examples/valid/*.proof; do node dist/src/cli.js \"$f\"; done",
      "status": "pass",
      "output": "7/7 exit 0"
    },
    {
      "command": "for f in examples/invalid/*.proof; do node dist/src/cli.js \"$f\"; done",
      "status": "pass",
      "output": "8/8 exit 1 with expected codes (E_ABSURD_NON_VOID, E_EXPECTED_FUNCTION, E_BRANCH_MISMATCH, E_DUPLICATE_THEOREM, E_EXPECTED_PAIR, E_TYPE_MISMATCH, E_UNBOUND_VAR, E_UNKNOWN_THEOREM)"
    },
    {
      "command": "node dist/src/cli.js --json examples/invalid/branch-mismatch.proof | sha256sum (twice)",
      "status": "pass",
      "output": "both runs 09e0107921fa3a6723a38e764a52d40e9e3db829583528dd716b76ff00be4e9b"
    },
    {
      "command": "npm ls --omit=dev; npm ls --all",
      "status": "pass",
      "output": "omit=dev: (empty); all: typescript@5.7.2, @types/node@22.10.2, undici-types@6.20.0"
    },
    {
      "command": "npm pack --dry-run --json; npm install ./mini-proof-kernel-1.0.0.tgz; ./node_modules/.bin/mini-proof ../examples/valid/and-comm.proof",
      "status": "pass",
      "output": "34 entries (dist/src, examples, README.md, LICENSE, package.json); installed 1 package; bin exit 0 'ok: proof script verified'; library import returns {ok:true}"
    }
  ],
  "blocking": [],
  "non_blocking": [
    {
      "file": "src/diagnostics.ts",
      "issue": "sanitizeMessage escapes C0/C1 control characters but leaves Unicode bidi formatting characters (U+202A–U+202E, U+2066–U+2069) and U+2028/U+2029 untouched; a hostile proof atom can visually reorder or spoof a text diagnostic line (no code execution, and --json is unaffected)."
    },
    {
      "file": "src/checker.ts",
      "issue": "Lemma.line and Lemma.column are populated in src/kernel.ts but never read anywhere; dead fields add noise to the public Environment/Lemma type."
    },
    {
      "file": "src/cli.ts",
      "issue": "Argument parsing has no end-of-options marker (--), so a proof file whose name begins with '-' can never be checked; minor, undocumented usability limitation."
    }
  ],
  "checked": [
    "Read all src files (sexpr.ts, ast.ts, checker.ts, kernel.ts, diagnostics.ts, recursion.ts, cli.ts, index.ts) and both test files",
    "Read package.json, package-lock.json, tsconfig.json, .gitignore, .github/workflows/ci.yml",
    "Read README.md, SECURITY.md, BUILD.md, FIXES.md, CHANGELOG.md, CONTRIBUTING.md, LICENSE",
    "Read all 7 valid and 8 invalid example proofs",
    "Ran npm ci, npm run typecheck, npm test in a clean temp copy (77 tests) and in the project",
    "Reproduced B1 probes at 255/256/2200 nesting via CLI at --max-depth 256 and default; checked stdout JSON, stderr, exit codes",
    "Probed direct parseType/parseTerm/check/infer recursion budget with 1022–5000-deep constructed trees",
    "Ran adversarial soundness probes (wrong inl/inr side, failed-theorem non-registration, lemma type mismatch, absurd premise, case-binding leakage, pair order, void lemma misuse, failed-then-same-name)",
    "Verified empty/comment-only/BOM inputs, usage errors, --help, invalid --max-depth values",
    "Verified deterministic JSON bytes and cross-checked BUILD.md sha256",
    "Grepped src/test/docs for network, child_process, eval, env usage, secrets/key patterns, emails, and absolute paths",
    "Inspected dependency licenses and lifecycle scripts; npm ls --omit=dev",
    "Inspected npm pack contents and installed the produced tarball into a consumer directory; ran bin and library entry",
    "Cross-checked README/SECURITY/BUILD claims against implementation behavior"
  ],
  "policy_ok": true
}
<<<END_LITTLETREE_REVIEW>>>

```

# Review round 1, attempt 0: Correctness and engineering quality

- Verdict: **PASS**
- Lens: `correctness`
- Model: `opencode-go/deepseek-v4.1-flash`
- Date: 2026-12-08T09:30:41.898Z
- Policy OK: yes

## Summary

独立复核未发现阻塞问题。在干净副本中执行 npm ci（added 3 packages）、npm run build、npm run typecheck 与 npm test 均通过，node:test 报告 68 个测试、9 个套件、0 失败；从零删除 dist 后重建亦通过。7 个合法样例经 CLI 全部退出 0，8 个非法样例全部退出 1，且 code/行/列与测试断言一致（E_TYPE_MISMATCH、E_UNBOUND_VAR、E_EXPECTED_FUNCTION、E_BRANCH_MISMATCH、E_DUPLICATE_THEOREM、E_ABSURD_NON_VOID、E_UNKNOWN_THEOREM、E_EXPECTED_PAIR）。--json 输出可 JSON.parse 且键为 {ok,diagnostics[{code,message,file,line,column}]}；同一输入两次运行的 JSON 输出 sha256 完全一致（09e01079…）；缺失文件/目录/非法 --max-depth 均退出 2 并将说明写入 stderr；空文件与纯注释文件退出 0。对抗性测试未能找到被错误接受的证明：自引用与互递归定理、非 Void 前提的 absurd、case 分支绑定泄漏、跨原子复用引理（单调、非多态）全部被拒；--max-depth 4096 下的 4090 层 lam/absurd/sameType 探针与 20000 条随机输入均未产生未捕获异常或栈溢出。npm pack 后可被消费者安装，库入口与 bin 均可运行；npm ls --omit=dev 为空，确认零运行时依赖。仅剩若干非阻塞整洁性与文档细节（UTF-8 BOM 未剥离、Lemma.line/column 死字段、两个测试名称与内容不符）。注：当前目录无 .git，故以干净副本模拟检出；Node 20/22 未在本地验证，CI 已配置三版本矩阵。

## Tests

- `rm -rf dist && npm run typecheck` — **pass**
  
  ```
  tsc -p tsconfig.json --noEmit; exit 0, no diagnostics
  ```
- `rm -rf dist && npm test` — **pass**
  
  ```
  tests 68 / suites 9 / pass 68 / fail 0 (build + kernel.test.js + cli.test.js)
  ```
- `临时干净副本: npm ci && npm run build && npm test` — **pass**
  
  ```
  added 3 packages; tsc OK; tests 68, fail 0
  ```
- `for f in examples/valid/*.proof; do node dist/src/cli.js "$f"; done` — **pass**
  
  ```
  7/7 exit=0, stdout 'ok: proof script verified'
  ```
- `for f in examples/invalid/*.proof; do node dist/src/cli.js "$f"; done` — **pass**
  
  ```
  8/8 exit=1 with expected code, e.g. fst-non-pair.proof:4:5: E_EXPECTED_PAIR
  ```
- `node dist/src/cli.js --json examples/invalid/unknown-theorem.proof` — **pass**
  
  ```
  exit=1; parseable JSON {ok:false, diagnostics:[{code:E_UNKNOWN_THEOREM,line:2,column:8,...}]}
  ```
- `sha256sum of two --json runs of branch-mismatch.proof` — **pass**
  
  ```
  both 09e0107921fa3a6723a38e764a52d40e9e3db829583528dd716b76ff00be4e9b
  ```
- `node probe.js: 20000 random inputs + depth probes (4090/4096) + soundness cases` — **pass**
  
  ```
  fuzz throws=0; deep inputs no stack overflow; all unsound candidates rejected
  ```
- `npm pack && npm i <tarball> && node use.js && node node_modules/mini-proof-kernel/dist/src/cli.js --help` — **pass**
  
  ```
  lib ok=true codes=10; bin prints usage, exit 0; 32 files packed
  ```
- `node dist/src/cli.js <empty> / <comments-only> / examples (dir) / --max-depth 0` — **pass**
  
  ```
  empty & comments exit 0; directory EISDIR exit 2; depth 0 exit 2
  ```
- `npm ls --omit=dev --depth=0` — **pass**
  
  ```
  mini-proof-kernel@1.0.0 └── (empty) — zero runtime deps
  ```

## Blocking findings

- none

## Non-blocking findings

- src/sexpr.ts: UTF-8 BOM 未剥离：带 BOM 的 proof 文件在 1:1 报 E_PARSE 'a top-level form must be a list'，并额外产出 1:15 的 E_TYPE_MISMATCH（第 1 个 ')' 之后的残余被当成第二个顶层形式）。Windows 记事本等编辑器默认写 BOM，属常见输入边界；建议在 readFileSync 后剥离一次前导 \uFEFF，其余位置计算不变。
- src/kernel.ts: Lemma 的 line/column 字段在 lemmas.set 时写入，但全仓无任何读取处，属死字段；可删除或用于 --json 的引理定义定位。
- test/kernel.test.ts: 第 256 行用例标签 'unannotated lambda in argument position' 与实际不符：该 lambda 位于 (app (lam ...) (tt)) 的函数位置，是“无法推断函数类型”而非参数位置。
- test/cli.test.ts: 第 33 行用例 'prints every diagnostic for a file with several problems' 使用的 duplicate-theorem.proof 只产生 1 条诊断，且断言行数恰为 1，与用例名矛盾；多诊断文本输出（源码顺序、逐行 file:line:column）目前无 CLI 级测试覆盖（我手工验证为两条且顺序正确）。
- README.md: Limitations 中 'Terminating a proof script is the author's job; the kernel does not implement normalization, so non-terminating proofs cannot be written in the first place.' 两句自相矛盾（语言中根本没有递归/不动点，不存在“作者负责终止”的问题），建议删去前半句以保持文档准确。

## Checked

- src/sexpr.ts, src/ast.ts, src/checker.ts, src/kernel.ts, src/cli.ts, src/diagnostics.ts, src/index.ts（逐行阅读）
- test/kernel.test.ts, test/cli.test.ts（逐行阅读，核对断言是否可失败）
- examples/valid 7 个、examples/invalid 8 个 fixture 的内容与预期 code/行列
- README.md、BUILD.md、CHANGELOG.md、CONTRIBUTING.md、SECURITY.md、LICENSE、.gitignore
- .github/workflows/ci.yml（Node 20/22/24 矩阵、typecheck、npm test、合法/非法样例步骤）
- package.json / package-lock.json / tsconfig.json（依赖固定、strict 选项、dist 布局、bin/types 路径）
- npm run typecheck、删除 dist 后 npm test、干净临时副本 npm ci+build+test
- 全部 fixture 的 CLI 退出码与诊断；--json 结构与退出码；两次运行 sha256 一致性
- CLI 用法错误路径：缺失文件、目录输入、--max-depth 0/abc/4097、--help
- 对抗性内核测试：自引用/互递归引理、absurd 非 Void 前提、case 分支绑定泄漏、跨原子引理复用、重复定理名跳过校验、空文件/纯注释
- 鲁棒性探针：20000 条伪随机输入无未捕获异常；--max-depth 4096 下 4090 层 lam/absurd/sameType 无栈溢出；深度超限返回 E_DEPTH_LIMIT
- 打包与消费者视角：npm pack（32 文件）、临时消费者安装、require('mini-proof-kernel') 与 bin --help
- 仓库内无绝对路径/用户名、无 TODO/FIXME/placeholder、无凭据字样；.littletree 辅助脚本亦无绝对路径

## Raw review output

```text
All gates verified. Final evidence gathered.

**What I inspected:** all 7 source modules, both test suites (68 tests), all 15 fixtures, README/BUILD/CHANGELOG/CONTRIBUTING/SECURITY/LICENSE, `.github/workflows/ci.yml`, `package.json`/`package-lock.json`/`tsconfig.json`/`.gitignore`.

**What I ran:** typecheck; `npm test` after deleting `dist`; a clean-copy `npm ci && npm run build && npm test`; every fixture through the CLI; JSON contract; byte-determinism; a 20 000-input fuzz harness; depth/recursion probes up to the documented 4096 ceiling; `npm pack` + consumer install (library `require` and bin).

**Soundness hunts that all failed to break the kernel:** self-referencing and mutually recursive theorems (`E_UNBOUND_VAR`), `absurd` with non-`Void` premises, case-branch binder leakage, lemma use at a different atom (`E_TYPE_MISMATCH`, monomorphic), duplicate-name proofs not checked, empty/comment-only files accepted, no stack overflow at `--max-depth 4096`, no uncaught throw across 20 000 random inputs.

<<<LITTLETREE_REVIEW>>>
{
  "verdict": "pass",
  "summary": "独立复核未发现阻塞问题。在干净副本中执行 npm ci（added 3 packages）、npm run build、npm run typecheck 与 npm test 均通过，node:test 报告 68 个测试、9 个套件、0 失败；从零删除 dist 后重建亦通过。7 个合法样例经 CLI 全部退出 0，8 个非法样例全部退出 1，且 code/行/列与测试断言一致（E_TYPE_MISMATCH、E_UNBOUND_VAR、E_EXPECTED_FUNCTION、E_BRANCH_MISMATCH、E_DUPLICATE_THEOREM、E_ABSURD_NON_VOID、E_UNKNOWN_THEOREM、E_EXPECTED_PAIR）。--json 输出可 JSON.parse 且键为 {ok,diagnostics[{code,message,file,line,column}]}；同一输入两次运行的 JSON 输出 sha256 完全一致（09e01079…）；缺失文件/目录/非法 --max-depth 均退出 2 并将说明写入 stderr；空文件与纯注释文件退出 0。对抗性测试未能找到被错误接受的证明：自引用与互递归定理、非 Void 前提的 absurd、case 分支绑定泄漏、跨原子复用引理（单调、非多态）全部被拒；--max-depth 4096 下的 4090 层 lam/absurd/sameType 探针与 20000 条随机输入均未产生未捕获异常或栈溢出。npm pack 后可被消费者安装，库入口与 bin 均可运行；npm ls --omit=dev 为空，确认零运行时依赖。仅剩若干非阻塞整洁性与文档细节（UTF-8 BOM 未剥离、Lemma.line/column 死字段、两个测试名称与内容不符）。注：当前目录无 .git，故以干净副本模拟检出；Node 20/22 未在本地验证，CI 已配置三版本矩阵。",
  "tests": [
    {"command": "rm -rf dist && npm run typecheck", "status": "pass", "output": "tsc -p tsconfig.json --noEmit; exit 0, no diagnostics"},
    {"command": "rm -rf dist && npm test", "status": "pass", "output": "tests 68 / suites 9 / pass 68 / fail 0 (build + kernel.test.js + cli.test.js)"},
    {"command": "临时干净副本: npm ci && npm run build && npm test", "status": "pass", "output": "added 3 packages; tsc OK; tests 68, fail 0"},
    {"command": "for f in examples/valid/*.proof; do node dist/src/cli.js \"$f\"; done", "status": "pass", "output": "7/7 exit=0, stdout 'ok: proof script verified'"},
    {"command": "for f in examples/invalid/*.proof; do node dist/src/cli.js \"$f\"; done", "status": "pass", "output": "8/8 exit=1 with expected code, e.g. fst-non-pair.proof:4:5: E_EXPECTED_PAIR"},
    {"command": "node dist/src/cli.js --json examples/invalid/unknown-theorem.proof", "status": "pass", "output": "exit=1; parseable JSON {ok:false, diagnostics:[{code:E_UNKNOWN_THEOREM,line:2,column:8,...}]}"},
    {"command": "sha256sum of two --json runs of branch-mismatch.proof", "status": "pass", "output": "both 09e0107921fa3a6723a38e764a52d40e9e3db829583528dd716b76ff00be4e9b"},
    {"command": "node probe.js: 20000 random inputs + depth probes (4090/4096) + soundness cases", "status": "pass", "output": "fuzz throws=0; deep inputs no stack overflow; all unsound candidates rejected"},
    {"command": "npm pack && npm i <tarball> && node use.js && node node_modules/mini-proof-kernel/dist/src/cli.js --help", "status": "pass", "output": "lib ok=true codes=10; bin prints usage, exit 0; 32 files packed"},
    {"command": "node dist/src/cli.js <empty> / <comments-only> / examples (dir) / --max-depth 0", "status": "pass", "output": "empty & comments exit 0; directory EISDIR exit 2; depth 0 exit 2"},
    {"command": "npm ls --omit=dev --depth=0", "status": "pass", "output": "mini-proof-kernel@1.0.0 └── (empty) — zero runtime deps"}
  ],
  "blocking": [],
  "non_blocking": [
    {"file": "src/sexpr.ts", "issue": "UTF-8 BOM 未剥离：带 BOM 的 proof 文件在 1:1 报 E_PARSE 'a top-level form must be a list'，并额外产出 1:15 的 E_TYPE_MISMATCH（第 1 个 ')' 之后的残余被当成第二个顶层形式）。Windows 记事本等编辑器默认写 BOM，属常见输入边界；建议在 readFileSync 后剥离一次前导 \\uFEFF，其余位置计算不变。"},
    {"file": "src/kernel.ts", "issue": "Lemma 的 line/column 字段在 lemmas.set 时写入，但全仓无任何读取处，属死字段；可删除或用于 --json 的引理定义定位。"},
    {"file": "test/kernel.test.ts", "issue": "第 256 行用例标签 'unannotated lambda in argument position' 与实际不符：该 lambda 位于 (app (lam ...) (tt)) 的函数位置，是“无法推断函数类型”而非参数位置。"},
    {"file": "test/cli.test.ts", "issue": "第 33 行用例 'prints every diagnostic for a file with several problems' 使用的 duplicate-theorem.proof 只产生 1 条诊断，且断言行数恰为 1，与用例名矛盾；多诊断文本输出（源码顺序、逐行 file:line:column）目前无 CLI 级测试覆盖（我手工验证为两条且顺序正确）。"},
    {"file": "README.md", "issue": "Limitations 中 'Terminating a proof script is the author's job; the kernel does not implement normalization, so non-terminating proofs cannot be written in the first place.' 两句自相矛盾（语言中根本没有递归/不动点，不存在“作者负责终止”的问题），建议删去前半句以保持文档准确。"}
  ],
  "checked": [
    "src/sexpr.ts, src/ast.ts, src/checker.ts, src/kernel.ts, src/cli.ts, src/diagnostics.ts, src/index.ts（逐行阅读）",
    "test/kernel.test.ts, test/cli.test.ts（逐行阅读，核对断言是否可失败）",
    "examples/valid 7 个、examples/invalid 8 个 fixture 的内容与预期 code/行列",
    "README.md、BUILD.md、CHANGELOG.md、CONTRIBUTING.md、SECURITY.md、LICENSE、.gitignore",
    ".github/workflows/ci.yml（Node 20/22/24 矩阵、typecheck、npm test、合法/非法样例步骤）",
    "package.json / package-lock.json / tsconfig.json（依赖固定、strict 选项、dist 布局、bin/types 路径）",
    "npm run typecheck、删除 dist 后 npm test、干净临时副本 npm ci+build+test",
    "全部 fixture 的 CLI 退出码与诊断；--json 结构与退出码；两次运行 sha256 一致性",
    "CLI 用法错误路径：缺失文件、目录输入、--max-depth 0/abc/4097、--help",
    "对抗性内核测试：自引用/互递归引理、absurd 非 Void 前提、case 分支绑定泄漏、跨原子引理复用、重复定理名跳过校验、空文件/纯注释",
    "鲁棒性探针：20000 条伪随机输入无未捕获异常；--max-depth 4096 下 4090 层 lam/absurd/sameType 无栈溢出；深度超限返回 E_DEPTH_LIMIT",
    "打包与消费者视角：npm pack（32 文件）、临时消费者安装、require('mini-proof-kernel') 与 bin --help",
    "仓库内无绝对路径/用户名、无 TODO/FIXME/placeholder、无凭据字样；.littletree 辅助脚本亦无绝对路径"
  ],
  "policy_ok": true
}
<<<END_LITTLETREE_REVIEW>>>

```

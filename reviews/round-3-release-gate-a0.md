# Review round 3, attempt 0: Independent release gate

- Verdict: **PASS**
- Lens: `release-gate`
- Model: `opencode-go/deepseek-v4.1-flash`
- Date: 2026-12-08T10:14:05.337Z
- Policy OK: yes

## Summary

独立复核未发现阻塞问题，上一轮 B1 已被真正修复：在项目目录和排除 node_modules/dist 的干净临时副本中执行 npm ci（3 个包）、npm run typecheck、npm test 均通过（77 tests / 10 suites / 0 fail）；7 个合法样例全部退出 0，8 个非法样例全部退出 1 且 code/line/column 与测试断言一致；--json 可 JSON.parse，两次运行 sha256 均为 09e01079…；255 层匹配 lambda 与 254 层嵌套 case 在 --max-depth 256 下退出 0，256/2200 层输入退出 1、stdout 为可解析 JSON 中的 E_DEPTH_LIMIT、stderr 为空，直接构造 5000 层 parseType/parseTerm/check/infer 均得到 E_DEPTH_LIMIT 而非 RangeError，未再发现栈溢出路径。npm ls --omit=dev 为空，npm audit --omit=dev 报告 0 漏洞；npm pack 生成 34 个文件，临时消费者安装后 bin 与库入口均可运行；CI action SHA 经 git ls-remote 核对确为 checkout/setup-node v4.4.0；未发现密钥、个人信息、绝对路径、运行期网络/eval/子进程，仓库无 Pages 站点需要检查。剩余仅为非阻塞发布细节：package.json 缺少 repository/homepage/bugs，CHANGELOG 将已在工作树的修复放在 [Unreleased] 而版本仍为 1.0.0，缺少 prepack/prepare 构建钩子，README 结构图漏列 src/recursion.ts 且开头 mini-proof 命令未说明需全局安装，内部 .littletree/reviews 未被 .gitignore 忽略，CLI 无 -- 选项终结符，bidi 控制符未转义；这些不影响本次门禁的核心正确性、安全性与可发布性。

## Tests

- `npm ci (clean temp copy excluding node_modules/dist)` — **pass**
  
  ```
  added 3 packages in 924ms
  ```
- `npm run typecheck` — **pass**
  
  ```
  tsc -p tsconfig.json --noEmit, exit 0
  ```
- `npm test` — **pass**
  
  ```
  tests 77, suites 10, pass 77, fail 0
  ```
- `for f in examples/valid/*.proof; do node dist/src/cli.js $f; done` — **pass**
  
  ```
  7/7 exit 0, ok: proof script verified
  ```
- `for f in examples/invalid/*.proof; do node dist/src/cli.js --json $f; done` — **pass**
  
  ```
  8/8 exit 1; codes and positions match INVALID_CASES
  ```
- `node dist/src/cli.js --json examples/invalid/branch-mismatch.proof | sha256sum (twice)` — **pass**
  
  ```
  09e0107921fa3a6723a38e764a52d40e9e3db829583528dd716b76ff00be4e9b both runs
  ```
- `node dist/src/cli.js --json --max-depth 256 (255/256/2200-level matched proofs)` — **pass**
  
  ```
  255 exit 0; 256 and 2200 exit 1 with E_DEPTH_LIMIT in JSON, stderr empty
  ```
- `node probe.js (5000-level direct parseType/parseTerm/check/infer)` — **pass**
  
  ```
  parseType, parseTerm, check, infer all E_DEPTH_LIMIT, no RangeError
  ```
- `npm ls --omit=dev --all && npm audit --omit=dev` — **pass**
  
  ```
  empty dependency tree; 0 vulnerabilities
  ```
- `npm pack --dry-run; npm pack + npm install in temp consumer` — **pass**
  
  ```
  34 files; installed bin and require() both work
  ```
- `git ls-remote --tags https://github.com/actions/checkout https://github.com/actions/setup-node` — **pass**
  
  ```
  both pinned SHAs match v4.4.0 tags
  ```
- `npm publish --dry-run` — **pass**
  
  ```
  34 files, 1.0.0, dry-run success; only login warning
  ```
- `npm test on Node 20/22 (CI matrix)` — **not_run**
  
  ```
  local Node 24.19.0 only; workflow configures 20/22/24
  ```

## Blocking findings

- none

## Non-blocking findings

- package.json: 缺少 repository/homepage/bugs 字段。核心元数据与 tarball 均可发布，但公开 npm 发布前应补真实仓库与问题跟踪地址；当前工作区无远端 URL，无法凭空填写。
- CHANGELOG.md: [Unreleased] 中的 BOM、控制字符与深度修复已经存在于当前工作树，而 package.json 仍为 1.0.0；发布前应将这些条目并入 1.0.0 或把版本提升为 1.0.1，避免发布说明与制品不一致。
- package.json: 没有 prepack/prepare 构建钩子。在未构建的干净检出上 npm pack 只生成 18 个文件且不含 dist/src，main/bin 会缺失；README 要求先 npm run build，因此不阻塞，但建议加 prepack 钩子。
- .gitignore: .littletree/ 与 reviews/ 未被忽略；若公开发布 GitHub 仓库，会把内部提示词、日志和评审记录一并发布，建议清理或加入 .gitignore。
- README.md: Project structure 漏列 src/recursion.ts；开头 mini-proof 命令在 npm ci && npm run build 后并不可用（未说明 npm link/global install）；--json 写成 exactly 但实际为两空格缩进的多行 JSON（可正常 parse）。
- src/cli.ts: 不支持 -- 选项终结符，无法检查以 - 开头的文件名；此前已记录为非阻塞。
- src/diagnostics.ts: sanitizeMessage 未转义 Unicode 双向控制符（U+202A..U+202E、U+2066..U+2069），恶意证明仍可影响终端显示；C0/C1/ESC 已转义，非阻塞。
- src/checker.ts: Lemma.line/column 字段从未使用；不影响行为，可删除或用于诊断。

## Checked

- 阅读 README、LICENSE、CONTRIBUTING、SECURITY、CHANGELOG、BUILD、FIXES、package.json、package-lock、tsconfig、.gitignore、CI、全部 src/test 与 examples
- 核对 B1 修复：MAX_DEPTH_CEILING=256、MAX_RECURSION_DEPTH=1024、sameType/formatType 迭代、BOM 剥离、C0/C1 转义；用 255 层 lambda、254 层 case、256/2200 层输入与 5000 层直接 AST 复测
- 执行干净副本 npm ci/typecheck/test，并检查项目内 npm test 与全部 fixture 输出
- 检查 JSON 结构、两次运行字节确定性、缺失文件/用法错误/空文件/纯注释/BOM/--max-depth 边界
- 检查 npm ls --omit=dev、npm audit --omit=dev、npm pack 内容、临时消费者安装后的 bin 与库 API
- 核对 CI workflow 命令、action SHA 与 permissions，并用 git ls-remote 验证 v4.4.0 标签
- grep 密钥、个人信息、绝对路径、运行期网络/eval/child_process/process.env，并检查 .littletree/reviews 内容
- 确认无 GitHub Pages 或站点文件；核对 package.json/package-lock/CHANGELOG 版本与文档声明

## Raw review output

```text
<<<LITTLETREE_REVIEW>>>
{
  "verdict": "pass",
  "summary": "独立复核未发现阻塞问题，上一轮 B1 已被真正修复：在项目目录和排除 node_modules/dist 的干净临时副本中执行 npm ci（3 个包）、npm run typecheck、npm test 均通过（77 tests / 10 suites / 0 fail）；7 个合法样例全部退出 0，8 个非法样例全部退出 1 且 code/line/column 与测试断言一致；--json 可 JSON.parse，两次运行 sha256 均为 09e01079…；255 层匹配 lambda 与 254 层嵌套 case 在 --max-depth 256 下退出 0，256/2200 层输入退出 1、stdout 为可解析 JSON 中的 E_DEPTH_LIMIT、stderr 为空，直接构造 5000 层 parseType/parseTerm/check/infer 均得到 E_DEPTH_LIMIT 而非 RangeError，未再发现栈溢出路径。npm ls --omit=dev 为空，npm audit --omit=dev 报告 0 漏洞；npm pack 生成 34 个文件，临时消费者安装后 bin 与库入口均可运行；CI action SHA 经 git ls-remote 核对确为 checkout/setup-node v4.4.0；未发现密钥、个人信息、绝对路径、运行期网络/eval/子进程，仓库无 Pages 站点需要检查。剩余仅为非阻塞发布细节：package.json 缺少 repository/homepage/bugs，CHANGELOG 将已在工作树的修复放在 [Unreleased] 而版本仍为 1.0.0，缺少 prepack/prepare 构建钩子，README 结构图漏列 src/recursion.ts 且开头 mini-proof 命令未说明需全局安装，内部 .littletree/reviews 未被 .gitignore 忽略，CLI 无 -- 选项终结符，bidi 控制符未转义；这些不影响本次门禁的核心正确性、安全性与可发布性。",
  "tests": [
    {"command": "npm ci (clean temp copy excluding node_modules/dist)", "status": "pass", "output": "added 3 packages in 924ms"},
    {"command": "npm run typecheck", "status": "pass", "output": "tsc -p tsconfig.json --noEmit, exit 0"},
    {"command": "npm test", "status": "pass", "output": "tests 77, suites 10, pass 77, fail 0"},
    {"command": "for f in examples/valid/*.proof; do node dist/src/cli.js $f; done", "status": "pass", "output": "7/7 exit 0, ok: proof script verified"},
    {"command": "for f in examples/invalid/*.proof; do node dist/src/cli.js --json $f; done", "status": "pass", "output": "8/8 exit 1; codes and positions match INVALID_CASES"},
    {"command": "node dist/src/cli.js --json examples/invalid/branch-mismatch.proof | sha256sum (twice)", "status": "pass", "output": "09e0107921fa3a6723a38e764a52d40e9e3db829583528dd716b76ff00be4e9b both runs"},
    {"command": "node dist/src/cli.js --json --max-depth 256 (255/256/2200-level matched proofs)", "status": "pass", "output": "255 exit 0; 256 and 2200 exit 1 with E_DEPTH_LIMIT in JSON, stderr empty"},
    {"command": "node probe.js (5000-level direct parseType/parseTerm/check/infer)", "status": "pass", "output": "parseType, parseTerm, check, infer all E_DEPTH_LIMIT, no RangeError"},
    {"command": "npm ls --omit=dev --all && npm audit --omit=dev", "status": "pass", "output": "empty dependency tree; 0 vulnerabilities"},
    {"command": "npm pack --dry-run; npm pack + npm install in temp consumer", "status": "pass", "output": "34 files; installed bin and require() both work"},
    {"command": "git ls-remote --tags https://github.com/actions/checkout https://github.com/actions/setup-node", "status": "pass", "output": "both pinned SHAs match v4.4.0 tags"},
    {"command": "npm publish --dry-run", "status": "pass", "output": "34 files, 1.0.0, dry-run success; only login warning"},
    {"command": "npm test on Node 20/22 (CI matrix)", "status": "not_run", "output": "local Node 24.19.0 only; workflow configures 20/22/24"}
  ],
  "blocking": [],
  "non_blocking": [
    {"file": "package.json", "issue": "缺少 repository/homepage/bugs 字段。核心元数据与 tarball 均可发布，但公开 npm 发布前应补真实仓库与问题跟踪地址；当前工作区无远端 URL，无法凭空填写。"},
    {"file": "CHANGELOG.md", "issue": "[Unreleased] 中的 BOM、控制字符与深度修复已经存在于当前工作树，而 package.json 仍为 1.0.0；发布前应将这些条目并入 1.0.0 或把版本提升为 1.0.1，避免发布说明与制品不一致。"},
    {"file": "package.json", "issue": "没有 prepack/prepare 构建钩子。在未构建的干净检出上 npm pack 只生成 18 个文件且不含 dist/src，main/bin 会缺失；README 要求先 npm run build，因此不阻塞，但建议加 prepack 钩子。"},
    {"file": ".gitignore", "issue": ".littletree/ 与 reviews/ 未被忽略；若公开发布 GitHub 仓库，会把内部提示词、日志和评审记录一并发布，建议清理或加入 .gitignore。"},
    {"file": "README.md", "issue": "Project structure 漏列 src/recursion.ts；开头 mini-proof 命令在 npm ci && npm run build 后并不可用（未说明 npm link/global install）；--json 写成 exactly 但实际为两空格缩进的多行 JSON（可正常 parse）。"},
    {"file": "src/cli.ts", "issue": "不支持 -- 选项终结符，无法检查以 - 开头的文件名；此前已记录为非阻塞。"},
    {"file": "src/diagnostics.ts", "issue": "sanitizeMessage 未转义 Unicode 双向控制符（U+202A..U+202E、U+2066..U+2069），恶意证明仍可影响终端显示；C0/C1/ESC 已转义，非阻塞。"},
    {"file": "src/checker.ts", "issue": "Lemma.line/column 字段从未使用；不影响行为，可删除或用于诊断。"}
  ],
  "checked": [
    "阅读 README、LICENSE、CONTRIBUTING、SECURITY、CHANGELOG、BUILD、FIXES、package.json、package-lock、tsconfig、.gitignore、CI、全部 src/test 与 examples",
    "核对 B1 修复：MAX_DEPTH_CEILING=256、MAX_RECURSION_DEPTH=1024、sameType/formatType 迭代、BOM 剥离、C0/C1 转义；用 255 层 lambda、254 层 case、256/2200 层输入与 5000 层直接 AST 复测",
    "执行干净副本 npm ci/typecheck/test，并检查项目内 npm test 与全部 fixture 输出",
    "检查 JSON 结构、两次运行字节确定性、缺失文件/用法错误/空文件/纯注释/BOM/--max-depth 边界",
    "检查 npm ls --omit=dev、npm audit --omit=dev、npm pack 内容、临时消费者安装后的 bin 与库 API",
    "核对 CI workflow 命令、action SHA 与 permissions，并用 git ls-remote 验证 v4.4.0 标签",
    "grep 密钥、个人信息、绝对路径、运行期网络/eval/child_process/process.env，并检查 .littletree/reviews 内容",
    "确认无 GitHub Pages 或站点文件；核对 package.json/package-lock/CHANGELOG 版本与文档声明"
  ],
  "policy_ok": true
}
<<<END_LITTLETREE_REVIEW>>>

```

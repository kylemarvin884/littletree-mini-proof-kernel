# Mini Proof Kernel：可离线校验的极小证明内核 · 项目报告

> 一个零运行时依赖的 TypeScript 证明检查器：用 S-表达式写命题逻辑证明，通过单调 STLC 的 Curry–Howard 对应做双向类型检查，CLI 输出带行列号的稳定错误码，并支持 --json 供脚本与 CI 使用。

- 项目 ID：`p-mxeh7g7x-aa1b6c`
- 状态：**已发布**
- 生成时间：2026-12-08 10:14:22 UTC
- 模型：`opencode-go/deepseek-v4.1-flash`（全程锁定，无其他模型）
- 项目类型：devtool / TypeScript
- 本地目录：`projects/2026-12-08-mini-proof-kernel`

## 为什么做这个项目

本轮选中的趋势是一条招聘帖（Zeit AI 招 product engineer，London），不含可验证的技术内容，且最近项目已覆盖同一主题，因此改选候选 2：HN 上出现《Building a theorem prover in pure TypeScript Types and proving Riemann with it》，同期还有关于 Alpöge 声称证明 ABC、Vojta 等猜想的帖子与《Beyond the Theorem Economy》，说明“证明能否被机器校验”正被讨论。本项目不验证任何数学声明，只提供一个小到可审计的检查内核，让命题逻辑证明能在本地被机械接受或拒绝。

**问题**：现有交互式定理证明器学习成本高、体积大，缺少一个能在一晚读完、离线运行、错误定位精确的参考实现；博客和帖子里的证明多为自然语言，无法机械校验。

**目标用户**：逻辑学与程序语言课程的学生/助教、想理解 proof kernel 原理的工程师，以及需要把证明检查接入 CI 的开发者。

### 热点证据

| 来源 | 标题 | 链接 |
| --- | --- | --- |
| newsnow/hackernews | Zeit AI (YC S24) is hiring a product engineer (London) | [打开](https://news.ycombinator.com/item?id=50805124) |
| — | Building a theorem prover in pure TypeScript Types and proving Riemann with it | [打开](https://news.ycombinator.com/item?id=50802686) |
| — | Alpöge claims proofs for ABC, Vojta, and other major number theory conjectures | [打开](https://news.ycombinator.com/item?id=50802204) |
| — | Beyond the Theorem Economy | [打开](https://news.ycombinator.com/item?id=50802424) |

**趋势聚合**：该主题聚合了 1 条条目，来源为 hackernews；综合评分 **0.7763**。评分拆解：来源 0.938、榜单 1、时效 1、跨来源 0、可工程化 0.2、娱乐化降权 0。

选择理由：
- 高权重来源
- 榜单第 1 位
- 24 小时内更新
- 可工程化关键词: ai

## 价值的依据

- **趋势依据**：上述证据链接来自抓取时的公开榜单，报告不补写未抓取到的事实。
- **需求依据**：项目把一次性新闻话题转化为可重复使用的工具，目标用户和成功标准在计划中预先定义。
- **工程依据**：构建测试通过；已完成 3 个审查视角，结论为全部通过；审查结论、阻塞问题和修复记录保存在 `reviews/`。
- **可验证性**：所有核心功能都有可执行入口和测试；发布仓库包含 README、许可证、CI 和变更记录。
- **局限**：趋势热度不等于市场需求；本报告不声称收入、用户量或性能优势。

## 项目价值

- **目标用户**：逻辑学与程序语言课程的学生/助教、想理解 proof kernel 原理的工程师，以及需要把证明检查接入 CI 的开发者。
- **核心价值**：把“这段命题逻辑证明有没有漏洞”变成一条本地命令：接受则退出码 0，拒绝则给出 file:line:col 与稳定错误码。成功信号是 6 个合法证明被接受、8 个非法证明被精确拒绝，且干净检出后一条命令跑通全部测试。
- **使用场景**：
  - S-表达式证明脚本解析，错误带精确行列号
  - 单调 STLC 双向类型检查内核，覆盖 →、∧、∨、⊤、⊥ 的引入与消去（Curry–Howard 对应）
  - theorem 声明与引理复用，check 指令逐条校验
  - CLI 文本/JSON 双输出与稳定错误码，可直接接入 CI
  - examples/ 提供可运行的正确证明与故意错误的证明对照集
- **成功标准**：
  - 干净检出后 npm ci && npm run build && npm test 全部通过，运行期无网络依赖与密钥。
  - 6 个合法证明（and-comm、curry、uncurry、or-comm、distribution、double-neg-intro）全部被接受，退出码 0。
  - 8 个非法证明全部被拒绝，退出码 1，且错误码与预期一致（类型不匹配、未绑定变量、对非函数应用、分支类型不一致、重复定理名、absurd 用于非 Void、未知 theorem、fst 用于非 pair）。
  - 诊断包含 file:line:column；同一输入两次运行的文本与 JSON 输出逐字节一致。
  - --json 输出可被 JSON.parse，结构为 {ok, diagnostics:[{code,message,file,line,column}]}。
  - 嵌套深度超过 --max-depth 的输入返回 E_DEPTH_LIMIT 而非栈溢出。

## 项目介绍

一个零运行时依赖的 TypeScript 证明检查器：用 S-表达式写命题逻辑证明，通过单调 STLC 的 Curry–Howard 对应做双向类型检查，CLI 输出带行列号的稳定错误码，并支持 --json 供脚本与 CI 使用。

**核心功能**

- S-表达式证明脚本解析，错误带精确行列号
- 单调 STLC 双向类型检查内核，覆盖 →、∧、∨、⊤、⊥ 的引入与消去（Curry–Howard 对应）
- theorem 声明与引理复用，check 指令逐条校验
- CLI 文本/JSON 双输出与稳定错误码，可直接接入 CI
- examples/ 提供可运行的正确证明与故意错误的证明对照集

**技术栈**：Node.js 20+, TypeScript (tsc), node:test, GitHub Actions

**范围外**：依赖类型、宇宙、多态、递归/归纳、归一化与转换检查；策略语言、交互式证明模式、编辑器插件、Web UI；自动定理证明、SMT 求解、验证任何公开数学声明；新闻抓取、摘要或聚合功能；网络请求、数据库、遥测、任何付费服务

**快速开始**

```bash
$ mini-proof examples/valid/and-comm.proof
ok: proof script verified

$ mini-proof examples/invalid/fst-non-pair.proof
examples/invalid/fst-non-pair.proof:4:5: E_EXPECTED_PAIR: fst requires a conjunction, but the argument has type p
```

**项目结构**：源码、测试、文档和 CI 均位于仓库根目录；详细说明见 `README.md`。

## 审查记录

| 轮次 | 视角 | 结论 | 阻塞问题 | 摘要 |
| ---: | --- | --- | ---: | --- |
| 1 | `correctness` | 通过 | 0 | 独立复核未发现阻塞问题。在干净副本中执行 npm ci（added 3 packages）、npm run build、npm run typecheck 与 npm test 均通过，node:test 报告 68 个测试、9 个套件、0 失败；从零删除 dist 后重建亦通过。7 个合法样例经 CLI 全部退出 0，8 个非法样例全部退出 1，且 code/行/列与测试断言一致（E_TYPE_MISMATCH、E_UNBOUND_VAR、E_EXPECTED_FUNCTION、E_BRANCH_MISMATCH、E_DUPLICATE_THEOREM、E_ABSURD_NON_VOID、E_UNKNOWN_THEOREM、E_EXPECTED_PAIR）。--json 输出可 JSON.parse 且键为 {ok,diagnostics[{code,message,file,line,column}]}；同一输入两次运行的 JSON 输出 sha256 完全一致（09e01079…）；缺失文件/目录/非法 --max-depth 均退出 2 并将说明写入 stderr；空文件与纯注释文件退出 0。对抗性测试未能找到被错误接受的证明：自引用与互递归定理、非 Void 前提的 absurd、case 分支绑定泄漏、跨原子复用引理（单调、非多态）全部被拒；--max-depth 4096 下的 4090 层 lam/absurd/sameType 探针与 20000 条随机输入均未产生未捕获异常或栈溢出。npm pack 后可被消费者安装，库入口与 bin 均可运行；npm ls --omit=dev 为空，确认零运行时依赖。仅剩若干非阻塞整洁性与文档细节（UTF-8 BOM 未剥离、Lemma.line/column 死字段、两个测试名称与内容不符）。注：当前目录无 .git，故以干净副本模拟检出；Node 20/22 未在本地验证，CI 已配置三版本矩阵。 |
| 2 | `security-product` | 通过 | 0 | 独立复核未发现阻塞问题，上一轮阻塞项 B1 已被真正修复并经实测确认：MAX_DEPTH_CEILING 降为 256，新增 src/recursion.ts 的 1024 层递归预算，sameType/formatType 改为迭代。在干净临时副本中 npm ci（3 个包）、npm run typecheck、npm test 全部通过（77 tests / 10 suites / 0 fail）；CLI 对 255 层嵌套箭头+匹配 lambda 的定理退出 0 且 --json 可解析，256 层与 2200 层输入退出 1、stdout 为可解析 JSON 中的 E_DEPTH_LIMIT、stderr 为空，不再出现 RangeError 或带绝对路径的 Node 栈；直接构造 1022/5000 层项调用 check、5000 层类型调用 parseType 均得到 E_DEPTH_LIMIT（1022 层合法项被接受），未发现栈溢出路径。7 个合法样例全部退出 0，8 个非法样例全部退出 1 且错误码/行列与测试一致；同一输入两次 --json 的 sha256 均为 09e01079…（与 BUILD.md 记录一致），空文件、纯注释、BOM 文件均被接受。安全与隐私方面：src 仅用 readFileSync 读取命令行给定路径，无网络、子进程、eval、环境变量、遥测或反序列化；未发现密钥、个人信息或绝对路径；npm ls --omit=dev 为空，dev 依赖仅 typescript(Apache-2.0)、@types/node(MIT)、undici-types(MIT)，无 postinstall；CI action 按 SHA 固定且权限为 contents:read；npm pack 共 34 个条目，只含 dist/src、examples、README、LICENSE、package.json，本地 tgz 安装后 bin 与库入口均可运行。README/SECURITY/BUILD/CHANGELOG/FIXES 与实现一致（--max-depth 1–256、退出码、JSON 形状、E_DEPTH_LIMIT、npm pack 内容、77 测试）。仅剩非阻塞细节：控制字符转义未覆盖 Unicode 双向控制符；Lemma.line/column 为未使用字段；CLI 无 -- 选项终结符，无法校验以 - 开头的文件名。Node 20/22 仅由 CI 矩阵覆盖，本机只在 Node 24 实测。 |
| 3 | `release-gate` | 通过 | 0 | 独立复核未发现阻塞问题，上一轮 B1 已被真正修复：在项目目录和排除 node_modules/dist 的干净临时副本中执行 npm ci（3 个包）、npm run typecheck、npm test 均通过（77 tests / 10 suites / 0 fail）；7 个合法样例全部退出 0，8 个非法样例全部退出 1 且 code/line/column 与测试断言一致；--json 可 JSON.parse，两次运行 sha256 均为 09e01079…；255 层匹配 lambda 与 254 层嵌套 case 在 --max-depth 256 下退出 0，256/2200 层输入退出 1、stdout 为可解析 JSON 中的 E_DEPTH_LIMIT、stderr 为空，直接构造 5000 层 parseType/parseTerm/check/infer 均得到 E_DEPTH_LIMIT 而非 RangeError，未再发现栈溢出路径。npm ls --omit=dev 为空，npm audit --omit=dev 报告 0 漏洞；npm pack 生成 34 个文件，临时消费者安装后 bin 与库入口均可运行；CI action SHA 经 git ls-remote 核对确为 checkout/setup-node v4.4.0；未发现密钥、个人信息、绝对路径、运行期网络/eval/子进程，仓库无 Pages 站点需要检查。剩余仅为非阻塞发布细节：package.json 缺少 repository/homepage/bugs，CHANGELOG 将已在工作树的修复放在 [Unreleased] 而版本仍为 1.0.0，缺少 prepack/prepare 构建钩子，README 结构图漏列 src/recursion.ts 且开头 mini-proof 命令未说明需全局安装，内部 .littletree/reviews 未被 .gitignore 忽略，CLI 无 -- 选项终结符，bidi 控制符未转义；这些不影响本次门禁的核心正确性、安全性与可发布性。 |

**测试与验证**

- 构建阶段自动化测试：`npm test` → **pass**
- 审查 R1 `correctness`：`rm -rf dist && npm run typecheck` → **pass**
- 审查 R1 `correctness`：`rm -rf dist && npm test` → **pass**
- 审查 R1 `correctness`：`临时干净副本: npm ci && npm run build && npm test` → **pass**
- 审查 R1 `correctness`：`for f in examples/valid/*.proof; do node dist/src/cli.js "$f"; done` → **pass**
- 审查 R1 `correctness`：`for f in examples/invalid/*.proof; do node dist/src/cli.js "$f"; done` → **pass**
- 审查 R1 `correctness`：`node dist/src/cli.js --json examples/invalid/unknown-theorem.proof` → **pass**
- 审查 R1 `correctness`：`sha256sum of two --json runs of branch-mismatch.proof` → **pass**
- 审查 R1 `correctness`：`node probe.js: 20000 random inputs + depth probes (4090/4096) + soundness cases` → **pass**
- 审查 R1 `correctness`：`npm pack && npm i <tarball> && node use.js && node node_modules/mini-proof-kernel/dist/src/cli.js --help` → **pass**
- 审查 R1 `correctness`：`node dist/src/cli.js <empty> / <comments-only> / examples (dir) / --max-depth 0` → **pass**
- 审查 R1 `correctness`：`npm ls --omit=dev --depth=0` → **pass**
- 审查 R2 `security-product`：`npm ci --no-audit --no-fund && npm run typecheck && npm test  (clean temp copy)` → **pass**
- 审查 R2 `security-product`：`npm run typecheck; npm test  (project directory)` → **pass**
- 审查 R2 `security-product`：`node dist/src/cli.js --json --max-depth 256 <tmp>/d255.proof` → **pass**
- 审查 R2 `security-product`：`node dist/src/cli.js --json --max-depth 256 <tmp>/d256.proof` → **pass**
- 审查 R2 `security-product`：`node dist/src/cli.js --json --max-depth 256 <tmp>/d2200.proof` → **pass**
- 审查 R2 `security-product`：`node -e '<direct check/parseType on 1022/1023/5000-deep constructed trees>'` → **pass**
- 审查 R2 `security-product`：`for f in examples/valid/*.proof; do node dist/src/cli.js "$f"; done` → **pass**
- 审查 R2 `security-product`：`for f in examples/invalid/*.proof; do node dist/src/cli.js "$f"; done` → **pass**
- 审查 R2 `security-product`：`node dist/src/cli.js --json examples/invalid/branch-mismatch.proof | sha256sum (twice)` → **pass**
- 审查 R2 `security-product`：`npm ls --omit=dev; npm ls --all` → **pass**
- 审查 R2 `security-product`：`npm pack --dry-run --json; npm install ./mini-proof-kernel-1.0.0.tgz; ./node_modules/.bin/mini-proof ../examples/valid/and-comm.proof` → **pass**
- 审查 R3 `release-gate`：`npm ci (clean temp copy excluding node_modules/dist)` → **pass**
- 审查 R3 `release-gate`：`npm run typecheck` → **pass**
- 审查 R3 `release-gate`：`npm test` → **pass**
- 审查 R3 `release-gate`：`for f in examples/valid/*.proof; do node dist/src/cli.js $f; done` → **pass**
- 审查 R3 `release-gate`：`for f in examples/invalid/*.proof; do node dist/src/cli.js --json $f; done` → **pass**
- 审查 R3 `release-gate`：`node dist/src/cli.js --json examples/invalid/branch-mismatch.proof | sha256sum (twice)` → **pass**
- 审查 R3 `release-gate`：`node dist/src/cli.js --json --max-depth 256 (255/256/2200-level matched proofs)` → **pass**
- 审查 R3 `release-gate`：`node probe.js (5000-level direct parseType/parseTerm/check/infer)` → **pass**
- 审查 R3 `release-gate`：`npm ls --omit=dev --all && npm audit --omit=dev` → **pass**
- 审查 R3 `release-gate`：`npm pack --dry-run; npm pack + npm install in temp consumer` → **pass**
- 审查 R3 `release-gate`：`git ls-remote --tags https://github.com/actions/checkout https://github.com/actions/setup-node` → **pass**
- 审查 R3 `release-gate`：`npm publish --dry-run` → **pass**
- 审查 R3 `release-gate`：`npm test on Node 20/22 (CI matrix)` → **not_run**

**计划阶段验收标准**

- [x] 干净检出后 npm ci && npm run build && npm test 全部通过，运行期无网络依赖与密钥。
- [x] 6 个合法证明（and-comm、curry、uncurry、or-comm、distribution、double-neg-intro）全部被接受，退出码 0。
- [x] 8 个非法证明全部被拒绝，退出码 1，且错误码与预期一致（类型不匹配、未绑定变量、对非函数应用、分支类型不一致、重复定理名、absurd 用于非 Void、未知 theorem、fst 用于非 pair）。
- [x] 诊断包含 file:line:column；同一输入两次运行的文本与 JSON 输出逐字节一致。
- [x] --json 输出可被 JSON.parse，结构为 {ok, diagnostics:[{code,message,file,line,column}]}。
- [x] 嵌套深度超过 --max-depth 的输入返回 E_DEPTH_LIMIT 而非栈溢出。

审查采用独立上下文：构建者、修复者和审查者分离；审查者禁止修改项目文件，文件指纹变化会使审查失效。未通过审查的项目不会发布。

## 发布信息

- GitHub 仓库：https://github.com/kylemarvin884/littletree-mini-proof-kernel
- Release：https://github.com/kylemarvin884/littletree-mini-proof-kernel/releases/tag/v1.0.0
- GitHub Pages：—
- Cloudflare Pages：—
- 版本：`v1.0.0`
- 可见性：`public`
- 许可证：`MIT`

- 发布说明：`RELEASE_NOTES.md`
- 变更记录：`CHANGELOG.md`
- 报告文件：`REPORT.md`（本文件）


## 数据来源与局限

**来源状态**

| 来源 | 状态 | 条目 | 最近检查 | 说明 |
| --- | --- | ---: | --- | --- |
| hackernews | 正常 | 25 | 2026-12-08 09:07:13 UTC | — |
| newsnow | 正常 | 437 | 2026-12-08 09:07:16 UTC | — |
| worldmonitor | 降级 | 0 | 2026-12-08 09:07:33 UTC | fetch failed |

- 主要来源：[NewsNow](https://newsnow.busiyi.world/)、[World Monitor](https://www.worldmonitor.app/dashboard)。
- World Monitor 在不同网络环境下可能被阻断或只返回未水合页面；此时状态标记为“降级”，不会用编造内容补齐。
- 热点标题和链接是抓取时的快照，可能随后被修改或删除。
- 项目由 AI agent 生成并审查，可能存在未被发现的缺陷；发布前已执行仓库内测试和三轮独立审查，但不构成任何明示或暗示的担保。
- 本项目不针对任何私人个体，不包含付费数据、抓取绕过或隐私侵犯逻辑。

## 风险与后续

- **已知风险**：范围蔓延到依赖类型或归纳，导致 90 分钟内无法完成：类型系统固定为单调 STLC，并在 README 明示非目标。；被误读为能验证真实数学证明：README 与 --help 明确只检查本格式的命题逻辑证明，不涉及任何公开数学声明。；检查器误接受非法证明：非法样例覆盖每条规则，并断言错误码而不只断言退出码。；错误定位质量不足：读取器从第一版就携带区间，测试断言具体行列。；样例过多导致超时：优先保留 and-comm、curry、distribution 与全部非法样例，or-comm 可裁剪。
- **后续维护**：按 `CONTRIBUTING.md` 提交问题；安全报告遵循 `SECURITY.md`。
- **数据更新**：热点只用于立项，项目本身不依赖新闻接口即可运行。

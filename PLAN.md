# Mini Proof Kernel：可离线校验的极小证明内核

## 1. 背景与选题说明

本轮排名第一的趋势是一条招聘信息：**Zeit AI (YC S24) is hiring a product engineer (London)**（<https://news.ycombinator.com/item?id=50805124>）。该链接是职位页/招聘帖，不包含可验证的技术细节，也没有可供工具化的用户问题；同时最近项目列表中已经出现过同名项目，继续做会重复。因此本项目改选候选 2：

**Building a theorem prover in pure TypeScript Types and proving Riemann with it**（<https://news.ycombinator.com/item?id=50802686>）

同期 HN 还出现了关于 Alpöge 声称证明 ABC、Vojta 等数论猜想的帖子（<https://news.ycombinator.com/item?id=50802204>）以及《Beyond the Theorem Economy》（<https://news.ycombinator.com/item?id=50802424>）。这些帖子说明“证明是否可被机器校验”是当下真实存在的讨论焦点，但其中任何数学声明都**不在本项目的验证范围内**，本项目也不对黎曼猜想、ABC 猜想或 Vojta 猜想作任何判断。

真正可工程化、且新闻周期过后仍然有用的东西是：一个**极小、可审计、零运行时依赖的证明检查内核**，让人能把命题逻辑证明写成脚本，并在本地得到“接受/拒绝 + 精确位置”的确定结果。它不解决数学猜想，只解决“我写的证明到底有没有漏洞”这个具体问题。

## 2. 问题

- 现有交互式定理证明器（Coq、Lean、Agda）学习曲线陡峭，安装体积大，不适合用来讲清“证明检查器到底怎么工作”。
- 教学与自学者需要一个小到可以一晚上读完源码的参考实现：语法、类型规则、错误定位都透明。
- 博客/帖子里的“证明”通常是自然语言，无法机械校验；缺少一个低门槛、离线、可脚本化的检查入口。
- 很多“mini prover”项目要么只支持无类型 lambda，要么直接跳到依赖类型，缺少中间层：**带 ∧/∨/⊤/⊥ 的单调 STLC + Curry–Howard 对应**，既够表达经典命题逻辑练习，又能在一屏内讲清规则。

## 3. 目标用户

- 逻辑学/程序语言课程的学生与助教：用 `.pf` 文件提交命题逻辑证明，CLI 给出确定的对错与行号。
- 想理解 proof kernel 的工程师：阅读 ~500 行 TypeScript 源码，配合 README 中的规则表。
- 写技术文章的开发者：用 `--json` 把检查结果接入自己的脚本或 CI。

## 4. 范围

### 做（in）

- S-表达式读取器：支持 `;` 行注释、字符串以外的原子、精确的行/列区间、嵌套深度上限（默认 512，超出报 `E_DEPTH_LIMIT`）。
- 类型：`(-> A B)`、`(and A B)`、`(or A B)`、`Unit`、`Void`、`(atom p)`。
- 项：变量、`(lam (x A) t)`、`(app f a)`、`(pair a b)`、`(fst t)`、`(snd t)`、`(inl t)`、`(inr t)`、`(case t (x l) (y r))`、`tt`、`(absurd t)`。
- 顶层指令：`(atom p)`、`(theorem name T term)`、`(check name)`；已通过检查的 theorem 可作为常量在后续项中引用（引理复用）。
- 双向类型检查：`check(term, expected)` 与 `infer(term)`；类型不含项，因此 `app` 无需类型层代换，类型相等为结构相等。
- CLI `proofcheck <file.pf> [--json] [--max-depth N]`：人类可读诊断（`file:line:col: E_CODE message`）与 `--json` 机器输出；退出码 0 表示全部通过，1 表示存在诊断，2 表示用法错误。
- 稳定错误码：`E_SYNTAX`、`E_UNBOUND`、`E_DUPLICATE`、`E_TYPE_MISMATCH`、`E_NOT_FUNCTION`、`E_NOT_PAIR`、`E_NOT_SUM`、`E_NOT_VOID`、`E_UNKNOWN_THEOREM`、`E_DEPTH_LIMIT`。
- `examples/` 下合法证明（and-comm、curry、uncurry、or-comm、distribution、double-neg-intro）与 `examples/broken/` 下故意错误的证明。
- 单元测试（`node --test`）、GitHub Actions CI、README（含规则表与快速开始）、MIT LICENSE。

### 不做（out）

- 依赖类型、宇宙、多态、递归/归纳、`fix`、证明无关性、归一化与转换检查。
- 策略语言、交互式证明模式、编辑器插件、Web UI、数据库、网络请求、遥测。
- 自动定理证明、SMT 求解、任何“证明黎曼/ABC/Vojta”的能力或声明。
- 与新闻内容相关的抓取、摘要或聚合功能。

## 5. 技术方案

- **语言/运行时**：TypeScript，Node.js 20+；`typescript` 仅为 devDependency，运行时零依赖。
- **结构**：
  - `src/sexpr.ts`：读取器，产出带 `{start,end,line,column}` 的节点；深度上限。
  - `src/syntax.ts`：类型与项的 AST、从 S-表达式到 AST 的转换（含 `E_SYNTAX`）。
  - `src/check.ts`：`Context`（常量名→类型）、`infer`/`check`、错误构造。
  - `src/program.ts`：按顺序处理 `atom`/`theorem`/`check`，收集诊断，保证“出错不中断、一次报告多条”。
  - `src/cli.ts`：参数解析、文本/JSON 渲染、退出码。
  - `test/*.test.ts`：读取器、检查器、CLI 行为。
- **规则对应（Curry–Howard）**：`lam/app` ↔ → 引入/消去；`pair/fst/snd` ↔ ∧ 引入/消去；`inl/inr/case` ↔ ∨ 引入/消去；`tt` ↔ ⊤ 引入；`absurd` ↔ ⊥ 消去。README 用表格逐条列出，并说明 `¬A` 写作 `(-> A Void)`。
- **诊断**：每个错误携带首个相关 token 的区间；一次检查输出全部错误，按出现顺序稳定排序；`--json` 输出 `{"ok":boolean,"diagnostics":[{"code","message","file","line","column"}]}`。
- **确定性与安全**：纯本地、无 I/O 副作用；递归深度受限；不执行用户输入中的任何代码。
- **验证方式**：合法/非法样例各成组，非法样例断言“退出码 + 错误码 + 行列号”，防止误接受。

## 6. 里程碑（约 90 分钟）

1. 0–10 分钟：仓库脚手架（`package.json`、`tsconfig.json`、`.gitignore`、LICENSE、CI 骨架）。
2. 10–25 分钟：S-表达式读取器 + 位置信息 + 深度上限 + 读取器测试。
3. 25–50 分钟：AST 转换、双向类型检查、错误码、program 顺序处理 + 核心测试。
4. 50–65 分钟：CLI（文本/JSON/退出码）、6 个合法样例与 8 个错误样例。
5. 65–80 分钟：补齐测试与样例断言、修复边界（空文件、重复定理名、未知 theorem、深度超限）。
6. 80–90 分钟：README、CI 落地、从干净检出跑通 `npm ci && npm run build && npm test`。

## 7. 风险

- **范围蔓延**：容易滑向依赖类型/归纳。对策：类型系统固定为单调 STLC，README 明示非目标。
- **过度承诺**：可能被误读为“能验证真实数学证明”。对策：README 与 CLI `--help` 明确声明只检查本格式的命题逻辑证明，不涉及任何公开数学声明。
- **错误定位质量**：无位置信息会让工具失去价值。对策：读取器从第一版就携带区间，测试断言具体行列。
- **误接受（soundness）**：检查器接受非法证明是最严重缺陷。对策：8 个以上非法样例覆盖每条规则，且断言错误码而非仅退出码。
- **时间预算**：若样例过多导致超时，优先保留 and-comm/curry/distribution 与全部非法样例；or-comm 作为可裁剪项。

## 8. 验收标准

1. 干净检出后 `npm ci && npm run build && npm test` 全部通过，运行期不访问网络、不需要任何密钥。
2. 6 个合法样例全部被接受（退出码 0，输出 `OK <name> : <type>`）。
3. 8 个非法样例全部被拒绝（退出码 1），且每个断言的错误码与预期一致：类型不匹配、未绑定变量、对非函数应用、分支类型不一致、重复定理名、`absurd` 用于非 `Void`、未知 theorem、`fst` 用于非 pair。
4. 错误信息包含 `file:line:column`；同一输入两次运行的文本与 JSON 输出完全一致。
5. `--json` 输出可被 `JSON.parse`，结构为 `{ok, diagnostics:[{code,message,file,line,column}]}`。
6. 嵌套超过 `--max-depth` 的输入返回 `E_DEPTH_LIMIT` 而非栈溢出。
7. README 的快速开始命令可原样执行成功；CI 在 Node 20 上通过。

## 9. 证据链接（逐字引用）

- <https://news.ycombinator.com/item?id=50805124> — Zeit AI (YC S24) is hiring a product engineer (London)
- <https://news.ycombinator.com/item?id=50802686> — Building a theorem prover in pure TypeScript Types and proving Riemann with it
- <https://news.ycombinator.com/item?id=50802204> — Alpöge claims proofs for ABC, Vojta, and other major number theory conjectures
- <https://news.ycombinator.com/item?id=50802424> — Beyond the Theorem Economy

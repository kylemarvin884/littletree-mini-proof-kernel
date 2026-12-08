# Mini Proof Kernel：可离线校验的极小证明内核 v1.0.0

一个零运行时依赖的 TypeScript 证明检查器：用 S-表达式写命题逻辑证明，通过单调 STLC 的 Curry–Howard 对应做双向类型检查，CLI 输出带行列号的稳定错误码，并支持 --json 供脚本与 CI 使用。

## Highlights

- S-表达式证明脚本解析，错误带精确行列号
- 单调 STLC 双向类型检查内核，覆盖 →、∧、∨、⊤、⊥ 的引入与消去（Curry–Howard 对应）
- theorem 声明与引理复用，check 指令逐条校验
- CLI 文本/JSON 双输出与稳定错误码，可直接接入 CI
- examples/ 提供可运行的正确证明与故意错误的证明对照集

## Quality gates

- `npm test`: **pass**
- Round 1 `correctness`: **pass**
- Round 2 `security-product`: **fail**
- Round 2 `security-product`: **pass**
- Round 3 `release-gate`: **pass**

- Full report: [REPORT.md](REPORT.md)


## Notes

This release was planned, built, and reviewed by LittleTree using a single locked model. The project is provided as-is under the repository license. See REPORT.md for sources, limitations, and the review trail.

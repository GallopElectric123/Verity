# 五个开源项目如何用于 Verity

[返回产品规范](SPEC.md) · 2026-12-29 源码快照 · 链接固定到本轮检查的提交

**结论**　保留 Verity 的 MCP 接口、事实快照和严格类型核验。把澄清、需求句式、工具适配、评测设计交给宿主按流程做。已提供 [Promptfoo 回归测试](../evals/promptfooconfig.yaml)，用户提交任务时不需要启动它。

## 复用决策

| 项目与根目录许可 | 能直接使用的东西 | 需要适配或自研 | 接入位置 |
| --- | --- | --- | --- |
| Proma · [AGPL-3.0](https://github.com/proma-ai/Proma/blob/86d9dfb511db4c1e3ffded3b6c3e312996f50cbf/LICENSE) | 上游的三个场景可供对照检查提问质量 | 独立编写澄清策略和用例，保留原话、出处、冲突和确认记录 | 宿主在准备前处理 |
| Daymade · [MIT](https://github.com/daymade/claude-code-skills/blob/6d79759c63a4c33a855451c7212e7d249e05dbc0/LICENSE) | EARS 句式和原作者的参考清单，可供写需求时查阅 | 判断条件是否成立，选择受支持的检查方式，无法检查时显式留空 | 需求到规则 |
| Prompt Master · [MIT](https://github.com/nidhinjs/prompt-master/blob/b9f82f6173b93bc6a2663c131262aa49150ca045/LICENSE) | 在支持 Agent Skills 的宿主中可单独选用原版生成模板 | 将宿主能力映射到输出格式，锁定必填字段，不让模板修改约束 | 确认后生成 |
| Sentry · [Apache-2.0](https://github.com/getsentry/skills/blob/6bc9c0e69772c3511c424a063e78f396566927dd/LICENSE) | 原版优化流程可供团队迭代提示词时独立使用 | 维护带预期结果的样本、评价分母和停止条件，冻结单次验收口径 | 离线改进 |
| Promptfoo · [MIT](https://github.com/promptfoo/promptfoo/blob/15b41af8dd509410adedaa17012ab16168fdcf3a/LICENSE) | CLI、测试集、JSON Schema 断言和对照报告 | 将 Verity 的结果接入评测，保留原有的硬失败和待复核语义 | 离线回归 |

前四个项目的相关目录以指令、参考资料和样例为主。没有可以直接导入并自动完成 Verity 验收的函数。表中“可用”描述技术选项。仓库没有复制这些上游 Skill、示例或实现，也不要求安装它们。若以后分发上游文件，逐文件核对适用许可、版权、修改标记和随附声明。下文只评价链接所指版本。

## 1. Proma · 什么时候需要打断用户

读 [任务分类与简报](https://github.com/proma-ai/Proma/blob/86d9dfb511db4c1e3ffded3b6c3e312996f50cbf/apps/electron/default-skills/prompt-clarifier/SKILL.md#L32-L64)、[追问和路由](https://github.com/proma-ai/Proma/blob/86d9dfb511db4c1e3ffded3b6c3e312996f50cbf/apps/electron/default-skills/prompt-clarifier/SKILL.md#L66-L104) 与 [评测样例](https://github.com/proma-ai/Proma/blob/86d9dfb511db4c1e3ffded3b6c3e312996f50cbf/apps/electron/default-skills/prompt-clarifier/evals/evals.json)。它先识别任务并整理上下文，按缺口的影响决定是否提问，最后把请求交给宿主已有工具。三个测试分别描述了性能优化、技术方案比较和改写指令的期望行为。测试文件中的预期是自然语言，仍需判定者。

**采用**　先从已有资料取值。缺口会改变交付对象、答案、范围或权限时，先问最能决定后续分支的问题。无影响的偏好可声明假设。资料中出现的行动要求不自动获得执行权限。

**自行实现**　用户原话、资料摘录、推断和未知分开存放。宿主判断是否存在歧义，MCP 根据显式缺值生成问题。Proma 的应用内路由及权限判断不移植。用相同资料分别测试“已知对象”“两个版本冲突”“用户只允许起草”，应分别观察到不重复问、展示分歧、没有外发动作。

## 2. Daymade · 怎样把一句话变成可验收要求

读 [六步优化流程](https://github.com/daymade/claude-code-skills/blob/6d79759c63a4c33a855451c7212e7d249e05dbc0/prompt-optimizer/SKILL.md#L33-L160) 与 [EARS 句式](https://github.com/daymade/claude-code-skills/blob/6d79759c63a4c33a855451c7212e7d249e05dbc0/prompt-optimizer/references/ears_syntax.md#L16-L73)。它区分无条件要求、事件、状态、可选条件和禁止行为，再结合领域知识与示例写出细化指令。这些内容能帮助表述需求，不能替宿主推断真实阈值。

**采用**　尽可能把原话写成“在什么条件下，哪个对象必须满足什么”，另写一个失败反例。每条记录都能反查原句。领域理论提出的新要求只作为建议。

**自行实现**　先在宿主中核实条件，再选检查器。比如“仅在补贴获批时计入 20 元”，审批未知时追问，批准后按确认值求和。不能把未知当作 0。复杂条件缺少实现时保留复核项。用 `present` 验证“有内容”无法证明“内容正确”。

## 3. Prompt Master · 同一份要求如何交给不同 Agent

读 [九项输入与工具路由](https://github.com/nidhinjs/prompt-master/blob/b9f82f6173b93bc6a2663c131262aa49150ca045/SKILL.md#L46-L75)、[带停止条件的模板](https://github.com/nidhinjs/prompt-master/blob/b9f82f6173b93bc6a2663c131262aa49150ca045/references/templates.md#L214-L253) 与 [输出自检](https://github.com/nidhinjs/prompt-master/blob/b9f82f6173b93bc6a2663c131262aa49150ca045/SKILL.md#L477-L493)。它根据任务、目标工具、格式等上下文选择模板，限制追问数量，最终给用户一段可带走的提示词。

**采用**　让宿主声明能够返回结构化对象、只能返回文本还是交付文件。按需提供输入、允许操作、输出结构和停止条件。优先从环境获取可知的能力，避免向用户重问。

**自行实现**　保持同一份 `contract_id` 及核验逻辑。对象直接验证，文本须被严格解析，文件由受信适配器提取并标出遗漏。不能解析时暂停。模板中的模型名称和参数说明不写入 Verity 核心。用同一份候选跨入口回放，比较每条检查结论。

## 4. Sentry · 怎样证明一次改写有价值

读 [契约与外部依赖](https://github.com/getsentry/skills/blob/6bc9c0e69772c3511c424a063e78f396566927dd/skills/prompt-optimizer/SKILL.md#L21-L55)、[范围定义](https://github.com/getsentry/skills/blob/6bc9c0e69772c3511c424a063e78f396566927dd/skills/prompt-optimizer/SPEC.md) 与 [对比、留出复验和停止策略](https://github.com/getsentry/skills/blob/6bc9c0e69772c3511c424a063e78f396566927dd/skills/prompt-optimizer/references/meta-optimization-loop.md#L17-L120)。流程先查失败是否来自上下文、工具、模型或指令，再在固定样本上比较改动并用未参与调优的样本复验。上游说明了实验方法，样本和执行环境由使用者提供。

**采用**　给每次实验保留原始输出、指令版本、失败原因、改动、结果和残余风险。用例最少应包含正常输入、遗漏、近似错误、材料不足和应交给人判断的内容。

**自行实现**　线上只改候选内容，每次修复都用原快照全量复验。离线才能调整通用提示词。发现原规则有误时回到确认，建立新快照。模型分数再高也不能覆盖未完成的复核。

## 5. Promptfoo · 哪些断言适合接进来

读 [评测 Skill](https://github.com/promptfoo/promptfoo/blob/15b41af8dd509410adedaa17012ab16168fdcf3a/plugins/promptfoo/skills/promptfoo-evals/SKILL.md#L19-L48)、[JSON 校验](https://github.com/promptfoo/promptfoo/blob/15b41af8dd509410adedaa17012ab16168fdcf3a/src/assertions/json.ts#L71-L111)、[相等判断](https://github.com/promptfoo/promptfoo/blob/15b41af8dd509410adedaa17012ab16168fdcf3a/src/assertions/equals.ts#L7-L40) 与 [结果聚合](https://github.com/promptfoo/promptfoo/blob/15b41af8dd509410adedaa17012ab16168fdcf3a/src/assertions/assertionsResult.ts#L325-L346)。

| 源码行为 | 具体风险 | Verity 的选择 |
| --- | --- | --- |
| `handleIsJson` 解析输出，可再按 Schema 校验 | 合法 JSON 仍可包含错误事实 | 用于验证报告结构，另核对预期状态、数值和依据 |
| `handleEquals` 对对象使用深比较，对标量按字符串比较 | 数值 `120` 和文本 `"120"` 可能被视作相同 | 在线保持严格类型，离线用带类型的对象或 Schema |
| `AssertionsResult` 设置数值阈值时按总分作结论 | 其他得分可能抵消某项失败 | 硬要求逐条判定。`fail` 优先于 `review`，不取平均分 |

**采用**　可以让评测器比较预期状态与真实输出。例如测试“漏了一条要求”时，预期业务结果为 `review`，得到 `review` 表示该测试通过。用 [echo](https://github.com/promptfoo/promptfoo/blob/15b41af8dd509410adedaa17012ab16168fdcf3a/src/providers/echo.ts) 只能重放输入，不能证明 Agent 或 Verity 实际运行过。模型评分只作为待调查线索。

**自行实现**　保留 Verity 的 [核验器](../agent/contracts.mjs) 与 [MCP 测试](../tests/agent.test.mjs)。确认版本、证据定位、遗漏项、人工决定以及是否允许外部操作都由产品流程负责。测试工具不得签发交付许可。

### 复跑离线评测

使用 Node.js 24.15 以上的 v24 版本、已安装项目依赖的仓库和独立的 Promptfoo 0.128.0 CLI。也可以直接用 pnpm 临时获取指定版本。从仓库根目录运行以下命令。

```sh
pnpm dlx promptfoo@0.128.0 eval -c evals/promptfooconfig.yaml --no-cache --no-write --no-share
```

[本地适配器](../evals/verity-provider.mjs) 将固定的合成资料和候选送进 `createVerifier()`，只返回可比较的业务状态、规则结果、期望值和缺口 ID。评测配置独立给出预期对象，并用 `is-json` 与对象形式的 `equals` 比对。此路径直接调用核验内核，真实 MCP 传输另由 `pnpm run test:agent` 覆盖。

| 固定输入 | 应观察到的业务状态 |
| --- | --- |
| 两箱各 100、20 件，候选填数字 120 | `pass` |
| 数量填成字符串 `"120"` 或数字 200（两例） | 均为 `fail` |
| 缺第二箱的盘点值 | `needs_input`，只问 `b` |
| 导览年代和字数都正确，Q3 无检查 | `review`，列出 Q3 |
| 导览年代错误，Q3 仍无检查 | `fail`，仍列出 Q3 |

本次用独立 CLI 回放 6 例，6 例与预期一致。另在临时副本中把 Q3 缺检查时的预期故意改成 `pass`，只有该例失败。没有调用生成模型，不能据此推断自然语言提取完整度、模型准确率或交付收益。

## 实现顺序

1. 先给每条用户要求分配稳定 ID，核对它与规则的对应关系，说明漏检项。用“所有已运行规则都成功，但还有一条原始要求没检查”做验收。
2. 固定用户确认版本，区分改草稿与改口径。给无法自动判定的内容保留意见、复核人及对应草稿版本。
3. 用相同的输入和同一核验器跑 Agent 与工作台。最后在留出任务上对照原始请求、仅澄清、仅核验和完整流程，分别公布漏放、误拦、复核和追问成本。

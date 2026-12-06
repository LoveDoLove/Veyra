# Veyra

<p align="center"><img src="assets/brand/veyra-logo.svg" alt="Veyra — 为编码智能体提供有证据支撑的工程记忆" width="620"></p>

[English](README.md) · [简体中文](README.zh-CN.md)

**为编码智能体提供工程记忆——每一段记忆都带凭据。**

Veyra 是面向 **Claude Code** 与 **DeepSeek Harness (DSH)** 的本地优先记忆层。它记住一个项目已经付出代价换来的决策、约束、根因和失败方案，并在每次召回时，拿这些记忆重新对照当前仓库。

多数智能体记忆只存文本。Veyra 存的是一条**可核查的主张**：结构化的证据锚点、明确的权威级别、验证状态，以及在读取时重新计算的信任状态。如果代码已经变了，这段记忆会被降级，而不是继续以肯定的语气被复述。

`本地 SQLite` · `零运行时依赖` · `不依赖向量模型` · `无需 API 密钥` · `无记忆守护进程` · `不向你的仓库写入任何东西`

[![npm](https://img.shields.io/npm/v/@lovedolove/veyra?color=16a34a)](https://www.npmjs.com/package/@lovedolove/veyra)
[![CI](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml/badge.svg)](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml)
[![node](https://img.shields.io/badge/node-%3E%3D22.12%20%3C25-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/package.json)
[![license](https://img.shields.io/badge/license-MIT-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-blueviolet)](https://github.com/LoveDoLove/Veyra)

---

## 问题

编码智能体每次开新会话都才华横溢，也每次都失忆。它重复阅读同样的文件，重复推导同样的约束，有时还会重新采用项目早已否决的修复方案。

常见的补救方式各有各的失效方式：

- **对话历史**随会话结束而消失，且与代码没有关联。
- **文档与笔记**会悄悄过期，没有任何东西告诉智能体哪句话今天仍然成立。
- **“什么都存”的记忆**会变成一堆自信的断言：没有权威级别，没有证据，也无法发现矛盾。
- **向量数据库**引入嵌入模型、API 密钥，以及一个并不等于“真相”的相似度分数。

Veyra 把工程记忆当作**一条关于仓库、需要持续维护的主张**，而不是一份聊天记录。

---

## Veyra 的不同之处

### 1. 记忆携带证据，而且证据会被重新核对

一条记录可以锚定到 URI、文件或函数（`path`、`symbol`、`startLine`、`endLine`）。证据强度有分级；每次读取时，记录都会对照当前仓库投影成五种状态之一：

| 信任状态 | 含义 | 智能体收到的提示 |
| --- | --- | --- |
| `trusted` | 证据可解析，且没有任何因素使其失效 | 可作为上下文，但仍需核对 |
| `review_required` | 相关文件发生了变化，或记录需要复核 | 依赖前先复核 |
| `stale` | 锚定的代码已经改变 | 先对照仓库重新验证 |
| `contradicted` | 与另一条记录冲突 | 双方都保持可见，以仓库为准 |
| `insufficient_evidence` | 没有可用锚点，或锚点无法解析 | 先补充证据 |

这是读取时的投影，不是写入时冻结的分数。上周成立的结论，这周被允许变得可疑。

### 2. 权威是一条阶梯，不是一种感觉

`candidate → derived → canonical`

写入闸门最多写入 `derived` 记录；自动捕获的观察在通过闸门前保持 `candidate`。`canonical` 需要显式晋升；与当前任务的相似度永远不会赋予权威性，候选记录也永远不会被当作真相。道理很简单：**被记住，不等于正确。**

### 3. 它记得死路

已知失败的方案（`negative`）和已知未解的调查（`unresolved`）都是一等公民。它们作为**覆盖性信息**出现在结果尾部：足以阻止重蹈覆辙，但绝不会伪装成正面匹配。

### 4. 矛盾保持可见

当新记录与旧记录冲突时，双方都会被保留，并用双向 `contradicts` 边连接。召回结果会附上 `[CONTRADICTION: … — verify against the repository]` 提示；`unlink <id> contradicts <target>` 可以双向、原子地删除一条错误边。没有任何矛盾会被悄悄“平均掉”。

### 5. 工作区边界是结构性的

每个 DSH 工作区都有独立的 SQLite 房间，以工作区身份为键——绝不使用可能越界的路径。自动学习只留在本工作区；跨工作区召回只能看到可复用知识；发布到中央记忆必须经过晋升流程。所有写入在落库前都要经过密钥与个人信息的脱敏处理。

### 6. 零基础设施

- 存储使用 `node:sqlite` 与 FTS5，数据落在磁盘上、仓库之外。
- 检索是确定性的：BM25、词元覆盖率、代码锚点亲和力、因果面、关系，以及 14 路倒数排名融合。没有嵌入服务，没有模型调用，没有网络请求。
- 没有记忆守护进程。（Claude Code 插件会在会话开始时启动一个只读的图谱 UI 服务，监听 `127.0.0.1:19876`。）

---

## 一条记忆如何流动

```text
智能体回合
   │
   ├─ 写入  规范化 → 脱敏 → 冲突检查 → 权威门禁 → SQLite
   │                                          └─ 只写 derived，绝不自动 canonical
   │
   └─ 读取  查询
              → FTS5/BM25 + 词元覆盖 + 锚点亲和 + 因果 + 关系
              → 加权综合分 + 14 路排名融合
              → 对照当前仓库做信任投影
              → 预算内上下文（≤ 6,000 字符），整条记录取舍
```

整合（consolidation）只提出建议，不执行动作：重复、矛盾、过期、替代、退役候选会被列出供复核。整合不会自行合并、删除或晋升。

---

## 快速上手

**环境要求：** Node.js `>=22.12.0 <25.0.0`。Claude Code（需支持插件），或 DSH `>=0.1.2-rc.1 <0.3.0-0`。

### Claude Code（推荐）

```text
/plugin marketplace add LoveDoLove/Veyra
/plugin install veyra@veyra
```

重启 Claude Code，然后检查 `/mcp`。Veyra 会注册 12 个 MCP 工具、3 个内置技能，以及 `/veyra:graph` 命令。

本地调试插件：

```sh
claude --plugin-dir /path/to/veyra
```

旧版全局 MCP 注册：

```sh
npm install -g @lovedolove/veyra
veyra plugin install claude
```

### DeepSeek Harness

```sh
dsh plugin --profile web add @lovedolove/veyra
```

### 最初五分钟

1. 让智能体记住一条项目约束——它会调用 `veyra_remember`。
2. 在后续回合问一个相关问题；召回会把记录连同信任状态一起注入。
3. 运行 `/veyra` 查看状态，`/veyra health` 查看质量报告。
4. 打开 `/veyra:graph` 或 <http://127.0.0.1:19876/veyra> 查看图谱。

不会向仓库写入任何内容。存储位于 `$DSH_HOME/veyra`（默认 `~/.dsh/veyra`），或 `VEYRA_HOME` 指向的位置。0.9.4 的存储根变更不会自动迁移；如需复用旧的 `~/.veyra` 存储，请设置 `VEYRA_HOME`。

---

## MCP 工具面

| 工具 | 作用 |
| --- | --- |
| `veyra_remember` | 存储持久知识，可附带证据锚点。显式记录成为 `derived`，绝不会是 `canonical`。 |
| `veyra_recall` | 当前工作区与可复用知识的混合召回；返回记录、生成 id，以及可选的 trace。 |
| `veyra_inspect` | 查看完整记录：证据、因果面、来源、关系。 |
| `veyra_forget` | 软遗忘。受保护或 `canonical` 记录需要覆盖参数与理由。 |
| `veyra_promote` | 变更权威级别。`canonical` 需要 `explicit:true`；`central:true` 发布到中央记忆。 |
| `veyra_feedback` | 记录成功或失败结果，可关联到某次召回生成。 |
| `veyra_recurrence` | 默认只读；`autoCandidate` 可生成一条待审候选。 |
| `veyra_health` | 九类质量指标、六类发现，以及写入门禁统计。 |
| `veyra_code_status` | 代码智能索引新鲜度；降级时给出指引，而不是猜测。 |
| `veyra_change_impact` | 把变更文件映射到受影响的记忆与锚点；可选生成复核候选。 |
| `veyra_stale_ledger` | 分页列出 `validation: stale` 的记录账本。 |
| `veyra_graph` | 本地关系与信任图谱投影。 |

此外还有 DSH 命令（`/veyra recall`、`inspect`、`health`、`promote`、`audit contradictions`、`observatory …`）和只读 HTTP 视图：`/veyra`、`/veyra/graph`、`/veyra/record`、`/veyra/search`。

---

## 诚实的边界

Veyra 刻意保守，文档也会写清楚边界在哪里：

- **证据是可选的。** 写入时只校验锚点结构；路径能否解析要到读取时才检查。没有可用证据的记录会读取为 `insufficient_evidence`。
- **“语义”指词元覆盖。** Veyra 使用确定性的重叠度与 Jaccard 评分，而非嵌入。这是为了本地性与可复现性做出的设计选择，不是在宣称神经检索的质量。
- **`canonical` 由显式参数把关，而不是身份认证。** 宿主有责任在设置它之前询问人类。
- **Claude Code 的房间身份是规范化的项目路径。** 同一份检出上的两个会话会有意共享记忆；不同检出则不会。
- **有本地 HTTP 服务，但没有记忆守护进程。** Claude Code 插件会在会话开始时启动只读图谱 UI；记忆路径本身没有后台 worker。
- **基准测试基于夹具。** 测试框架覆盖 45 个维度，能力矩阵报告称本轮没有运行召回质量基准。受控研究报告的是一致性收益（首次编辑前调用次数的方差更小），代价是更多 token；并未发现显著的 token 节省。参见 [BENCHMARK.md](docs/BENCHMARK.md) 与 [research/](docs/research/)。

---

## 文档

| 从这里开始 | 深入阅读 |
| --- | --- |
| [技术白皮书](docs/WHITEPAPER.zh-CN.md) · [英文版](docs/WHITEPAPER.md) | 愿景、架构、核心概念、技术设计、路线图 |
| [记忆模型](docs/reference/memory-model.md) | 类型、权威、验证、信任、证据 |
| [工具](docs/reference/tools.md) · [命令](docs/reference/commands.md) | 完整的 MCP 与 CLI 接口 |
| [配置](docs/reference/configuration.md) | 存储根、配置项、环境变量 |
| [代码智能](docs/reference/code-intelligence.md) | 锚点、新鲜度、可选的 CBM 桥接 |
| [基准测试](docs/BENCHMARK.md) · [能力矩阵](docs/capability-matrix.md) | 哪些是实测，哪些只是设计意图 |
| [智能体指南](docs/agent-guides/README.md) · [AGENTS.md](AGENTS.md) | 贡献者与编码智能体的规则 |
| [更新日志](CHANGELOG.md) | 版本历史 |

---

## 参与贡献

先读 [AGENTS.md](AGENTS.md)，它会指向具体的任务指南。运行测试：

```sh
npm test
```

Veyra 刻意保持零运行时依赖。新增模块、依赖或 schema 变更都需要在 PR 中说明理由。

---

## 许可证

MIT © LoveDoLove

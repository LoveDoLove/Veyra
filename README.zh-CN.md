# Veyra

<p align="center"><img src="assets/brand/veyra-logo.svg" alt="Veyra — Engineering Intelligence for Coding Agents" width="620"></p>

[English](README.md) · [简体中文](README.zh-CN.md)

**为编码智能体提供持久化、有证据支撑的工程记忆与混合检索。** Veyra 学习你的编码智能体已经付出代价换来的教训，记住那些经受住仓库真相检验的教训，并在同样的问题再次出现时把它们放回智能体面前。

[![npm](https://img.shields.io/npm/v/@lovedolove/veyra?color=16a34a)](https://www.npmjs.com/package/@lovedolove/veyra)
[![CI](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml/badge.svg)](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml)
[![node](https://img.shields.io/badge/node-%3E%3D22.12%20%3C25-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/package.json)
[![license](https://img.shields.io/badge/license-MIT-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/LICENSE)
[![Marketplace](https://img.shields.io/badge/Claude-Plugins-blueviolet)](https://github.com/LoveDoLove/Veyra)

**本地 SQLite 存储。按工作区隔离。无守护进程。无 API 密钥。** 双通道支持 **Claude Code**（通过原生 Claude Plugins 与 MCP）和 **DeepSeek Harness (DSH)**。

---

## 为什么选择 Veyra？

编码智能体经常会重复推导项目已知的事实：为什么存在某个构建标志、哪个修复方案曾被否决及原因、哪个约束规范了某个模块，以及上周以来代码发生了什么变化。

Veyra 作为**持久化工程大脑**，完美弥补了这一空白：
- **有据可查**：每条记忆记录都带有严格的仓库证据锚点，无法验证的推测绝不作为事实存储。
- **读取时信任评估**：新鲜度与信任状态在每次读取时对照当前仓库实时计算（`trusted`、`stale`、`contradicted`）。
- **严格的工作区隔离**：按工作区身份隔离房间，同一仓库的不同工作区绝不泄露彼此记忆。
- **零仓库污染**：所有状态均存储在仓库外部（`$DSH_HOME/veyra` 或 `VEYRA_HOME`），不污染用户代码库。

---

## 核心功能 (v0.9.2)

1. **Claude Code 原生插件与市场支持**：
   - 内置 `.claude-plugin/`、`.mcp.json` 与 `marketplace.json`，支持通过 `/plugin marketplace add` 一键安装。
2. **自动化后台 UI 服务**：
   - `SessionStart` 生命周期钩子（`hooks/hooks.json`）在后台自动拉起 Veyra Network Graph WebUI 服务（`scripts/serve-ui.mjs`），并具备健壮的 `EADDRINUSE` 端口复用处理。
3. **双态工具名称映射**：
   - 所有内置技能（`veyra`、`veyra-memory-bootstrap`、`veyra-memory-curation`）支持双态工具名称（`veyra__veyra_...` / `veyra_...`），确保在 Claude Code 插件模式下完美调用。
4. **混合检索与图谱投影**：
   - 将语义相似度、词法匹配、因果标记与代码锚点亲和力融合成统一的召回评分流水线。

---

## 快速上手（Claude Code）

通过 Claude Code 插件市场安装 Veyra 原生插件：

```sh
# 在 Claude Code 中执行：
/plugin marketplace add LoveDoLove/Veyra
/plugin install veyra@veyra
```

或者通过本地开发调试、全局 CLI 注册：
```sh
# 本地插件调试
claude --plugin-dir /path/to/veyra

# 旧版全局 MCP 注册
npm install -g @lovedolove/veyra
veyra plugin install claude
```

重启 Claude Code 并输入 `/mcp`，或在会话中使用 `/veyra:graph`（插件命令按插件名命名空间化；`veyra plugin install claude` 还会安装可直接输入的 `/veyra-graph` 个人命令）打开网络图谱（CLI 中为 `veyra-graph`），即可可视化你的工程记忆网络。

---

## 快速上手（DeepSeek Harness）

将 Veyra 添加为 DSH 插件：

```sh
dsh plugin --profile web add @lovedolove/veyra
```

---

## 文档与白皮书

- **[技术白皮书 (简体中文)](docs/WHITEPAPER.zh-CN.md)** · **[Technical Whitepaper (English)](docs/WHITEPAPER.md)**
- **[Agent 指引与入口 (AGENTS.md)](AGENTS.md)**
- **[命令与工具参考](docs/reference/commands.md)**

---

## 许可证

MIT © LoveDoLove

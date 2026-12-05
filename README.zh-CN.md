# Veyra

<p align="center"><img src="assets/brand/veyra-logo.svg" alt="Veyra — Engineering Intelligence for Coding Agents" width="620"></p>

[English](README.md) · [简体中文](README.zh-CN.md)

**为编码智能体提供持久化、有证据支撑的工程记忆与混合检索。** Veyra 学习你的智能体已经付出代价换来的教训，记住那些经受住检验的，并在同样的问题再次出现时把它们放回智能体面前。

[![npm](https://img.shields.io/npm/v/@lovedolove/veyra?color=16a34a)](https://www.npmjs.com/package/@lovedolove/veyra)
[![CI](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml/badge.svg)](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml)
[![node](https://img.shields.io/badge/node-%3E%3D22.12%20%3C25-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/package.json)
[![license](https://img.shields.io/badge/license-MIT-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/LICENSE)

本地 SQLite 存储。按工作区隔离。无守护进程。无 API 密钥。双通道支持 **DeepSeek Harness (DSH)** 与 **Claude Code**（通过模型上下文协议 MCP）。

---

## 核心功能

- **有据可查的记忆**：每条记录都带有指向仓库的证据锚点，拒绝未经证实的推测成为事实。
- **Claude Code 原生集成**：支持 Claude Plugins 标准（`.claude-plugin`）与 MCP Server，随时调用检索、存储与图谱工具。
- **读取时信任评估**：新鲜度与信任状态在每次读取时对照当前仓库实时计算（`trusted`、`stale`、`contradicted`）。
- **严格的工作区隔离**：按工作区身份隔离房间，同一仓库的不同工作区绝不泄露彼此记忆。
- **零仓库污染**：所有状态均存储在仓库外部（`$DSH_HOME/veyra` 或 `VEYRA_HOME`），不污染用户代码库。

---

## 快速上手（Claude Code）

通过 Claude Code 插件市场安装 Veyra 原生插件：

```sh
# 在 Claude Code 中执行：
/plugin marketplace add LoveDoLove/Veyra
/plugin install veyra@veyra-marketplace
```

或者通过本地开发调试、全局 CLI 注册：
```sh
# 本地插件调试
claude --plugin-dir /path/to/veyra

# 旧版全局 MCP 注册
npm install -g @lovedolove/veyra
veyra plugin install claude
```

重启 Claude Code 并输入 `/mcp` 即可验证 Veyra 工具（`veyra_search`、`veyra_remember`、`veyra_graph`）已加载。

---

## 快速上手（DeepSeek Harness）

将 Veyra 添加为 DSH 插件：

```sh
dsh plugin --profile web add @lovedolove/veyra
```

---

## 许可证

MIT © LoveDoLove

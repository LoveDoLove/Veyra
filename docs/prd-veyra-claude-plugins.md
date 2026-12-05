# Veyra Claude Plugins 适配产品需求文档 (PRD)

## 1. 背景与目标
目前 Veyra 通过自定义 CLI 安装脚本（`src/plugin-cli.mjs`）手动将 MCP 服务注册到用户的 `~/.claude.json` 中。虽然实现了 Claude Code 的基础接入，但随着 Claude 官方生态对 **Claude Plugins**（插件标准）的成熟支持，我们需要将 Veyra 升级为标准化的 Claude 插件。

### 核心目标
- **标准化分发**：将 Veyra 封装为符合官方规范的 Claude Plugin（支持 `.claude-plugin/plugin.json`、`.mcp.json`）。
- **统一打包**：一步到位将 MCP 服务、工程记忆 Skills、Subagents 及相关工具统一打包。
- **平滑迁移**：提供自动清理旧版 `~/.claude.json` 中手动注册的 MCP 配置，避免双重注册冲突。
- **质量保障**：引入自动化静态校验脚本，保障插件配置与文件路径的正确性。

---

## 2. 架构设计与目录规范

### 2.1 目录结构
```text
Veyra/
├── .claude-plugin/
│   ├── plugin.json         # 插件元数据与组件声明
│   └── .mcp.json           # MCP 服务启动配置
├── src/                    # 源码及 MCP 服务实现
├── docs/                   # 文档及决策记录
└── ...
```

### 2.2 核心配置文件设计
- **`plugin.json`**：
  - 声明插件名称 (`veyra`)、版本、描述。
  - 关联 Skills 和 Subagents 的相对路径。
- **`.mcp.json`**：
  - 声明内置 MCP 服务的启动命令（如 `node src/mcp-server.mjs`）及环境变量。

---

## 3. 功能模块规划

### 3.1 插件元数据与打包规范
- 编写 `.claude-plugin/plugin.json`，确保遵循 Claude Code 官方插件 manifest 校验规则。
- 编写 `.mcp.json` 挂载 Veyra MCP server。

### 3.2 本地开发与测试校验
- 支持通过 Claude Code 的 `--plugin-dir` 参数进行本地加载与联调。
- 在测试套件中加入静态校验（检查 JSON 语法、入口文件是否存在、路径是否正确）。

### 3.3 迁移与清理机制
- 升级 CLI 命令（在 `src/plugin-cli.mjs` 或新迁移工具中）：检测到旧版 `mcpServers.veyra` 存在时，提示用户并提供自动清理/迁移选项，引导使用官方插件安装通道。

---

## 4. 实施阶段与排期
- **Phase 1**：创建 `.claude-plugin/plugin.json` 与 `.mcp.json`，完成基础结构封装。
- **Phase 2**：实现静态校验与测试用例。
- **Phase 3**：实现旧配置清理与迁移引导逻辑。
- **Phase 4**：编写使用文档及发布验证。

---

## 5. 风险评估
- **生态迭代风险**：Claude Plugins 规范可能伴随 Claude Code 版本更新演进。应对策略：保持轻量配置文件，定期同步官方文档。
- **配置冲突风险**：老用户若未清理旧配置可能导致 MCP 冲突。应对策略：通过迁移脚本自动检测并清理。

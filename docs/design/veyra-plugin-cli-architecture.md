# Architectural Design: Veyra Global Plugin CLI (`veyra plugin install claude`)

## 1. Overview
This document specifies the architecture for Veyra's global plugin manager (`veyra plugin install claude`), inspired by the robust plugin installation and idempotency design of `billion-context`. It automates registering Veyra's MCP server and session hooks into Claude Code safely.

## 2. Module Boundaries & Data Shapes

```text
┌─────────────────────────────────────────────────────────────┐
│                      Veyra CLI Runner                       │
│                      (bin/veyra.mjs)                        │
└──────────────┬──────────────────────────────┬───────────────┘
               │                              │
               ▼                              ▼
┌──────────────────────────────┐┌─────────────────────────────┐
│    src/plugin-cli.mjs        ││   src/daemon.mjs            │
│    (Install / Remove / List) ││   (MCP Stdio + HTTP 19876)  │
└──────────────┬───────────────┘└─────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────────────────────┐
│                   Global Claude Settings                    │
│                   • ~/.claude.json (mcpServers)             │
│                   • ~/.claude/settings.json (hooks)         │
│                   • ~/.claude/commands/veyra-recall.md      │
└─────────────────────────────────────────────────────────────┘
```

## 3. Core Capabilities & Invariants

1. **Content-Based Ownership**: The plugin installer inspects existing configuration blocks (`isOursVeyraEntry`) before updating, preventing accidental clobbering of user edits.
2. **Backup Discipline**: Prior to modifying any configuration file, snapshots are saved to `.veyra-bak` and tracked via `.veyra-last` hashes.
3. **Cross-Platform Executable Resolution**: Uses `PATHEXT` ranking and wrapper checks to locate the `claude` CLI executable reliably across macOS, Linux, and Windows.
4. **Zero Repo Pollution**: All plugin registrations operate exclusively within `~/.claude/` and `~/.claude.json`.

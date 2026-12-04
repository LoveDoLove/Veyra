# Research Report: Billion-Context Plugin Installation & Claude Code Integration

## 1. Overview

This research document analyzes how the **billion-context** repository (`/home/lovedolove/projects/refs/billion-context/`) implements its global plugin installation architecture (`bili plugin install <agent>`), focusing specifically on **Claude Code** integration. It outlines the architectural patterns, configuration hooks, MCP registration methods, and idempotency guarantees, and proposes how **Veyra** can adopt a similar clean global installation and plugin registration mechanism (`veyra plugin add claude` or npm global install).

---

## 2. Billion-Context Plugin Architecture for Claude Code

Billion-context avoids complex proprietary runtimes by leveraging Claude Code's native extension points: **managed configuration blocks (`settings.json`)**, **lifecycle hooks (`hooks.SessionStart` and `hooks.SubagentStart`)**, **Model Context Protocol (`claude mcp add`)**, and **user-level Markdown slash commands (`commands/acp-cache.md`)**.

### 2.1 Managed Settings Block (`~/.claude/settings.json`)

When a user runs `bili plugin install claude`, billion-context injects or updates a managed configuration block in `~/.claude/settings.json` (respecting `CLAUDE_CONFIG_DIR`):

1. **Environment Variables**:
   - `env.ANTHROPIC_BASE_URL`: Pinned to a stable local loopback proxy URL wrapped with `/bili/` (e.g., `http://127.0.0.1:8787/bili/https://api.anthropic.com`). This routes all API traffic through the proxy for compression, salvage, and caching without MITM certificates.
   - `env.ANTHROPIC_VERTEX_BASE_URL`: Pinned similarly when Vertex AI is enabled (`vertexEnabled: true`).
   - `env.DISABLE_AUTO_COMPACT`: Set to `"1"` so billion-context owns context compression while manual `/compact` remains functional.
2. **Lifecycle Hooks**:
   - `hooks.SessionStart`: Registers a command running the native bootstrap script (`node <pkg-root>/dist/claude-native-bootstrap.js`). Billion-context uses a shell-portable formatter (`portableHookCommand`) that normalizes path separators (forward slashes) and handles Windows command quoting safely.
   - `hooks.SubagentStart`: Registers a lane-token tracking hook (`node <pkg-root>/dist/claude-subagent-hook.js`) for subagent session attribution (#5095).

### 2.2 MCP Server Registration (`claude mcp add`)

Billion-context registers its MCP server using the official Claude CLI:
```bash
claude mcp add bili --scope user -e BILI_MCP_PROXY=<stableOrigin> -- node <mcpEntryJs>
```
- **Robust CLI Resolution**: Handles Windows `.cmd`/`.bat` wrappers via `child_process.execFileSync` and uses `where.exe` with `PATHEXT` ranking to locate the correct `claude` executable across operating systems.
- **State Management**: Reads/writes `~/.claude.json` (`mcpServers.bili`) with content-based ownership checks (`claudeMcpFaceAction`) to distinguish its own managed entries from foreign or user-edited MCP servers.

### 2.3 User-Level Slash Commands (`~/.claude/commands/acp-cache.md`)

To expose custom commands without an in-process plugin API, billion-context deploys model-mediated markdown slash commands into `<configdir>/commands/acp-cache.md`. When invoked, the markdown prompt instructs Claude Code to execute the `acp_cache` MCP tool and paste its verbatim output.

### 2.4 Idempotency, Backup, and Ownership Discipline

- **Content-Based Ownership**: Checks whether existing hooks or base URLs match known patterns (`isOursSessionStartEntry`, `isBiliClaudeBaseUrl`) before modifying them. Foreign user configurations are never clobbered; instead, they are reported in human-readable notes.
- **Backup Discipline (`.bili-bak` and `.bili-last`)**: Before modifying any config file, billion-context snapshots the pristine state into `<file>.bili-bak` and tracks its latest written hash in `<file>.bili-last`. This ensures that upgrades, re-installs, and removals correctly preserve or restore user edits.

---

## 3. Adopting a Similar Mechanism for Veyra (`veyra plugin add claude`)

Veyra (`@lovedolove/veyra`) can adopt this exact pattern to provide a seamless global installation and plugin registration command (`veyra plugin add claude` or `veyra plugin install claude`).

### 3.1 Proposed Veyra Plugin CLI (`veyra plugin install claude`)

Following billion-context's architecture, Veyra's CLI can support:
```bash
veyra plugin install claude
veyra plugin remove claude
veyra plugin list
```

### 3.2 What `veyra plugin install claude` Will Perform

1. **MCP Server Registration**:
   Execute Claude CLI to register Veyra's MCP server (`src/mcp-server.mjs`) at user scope:
   ```bash
   claude mcp add veyra --scope user -- node /absolute/path/to/veyra/src/mcp-server.mjs
   ```
   Alternatively, directly update `~/.claude.json` under `mcpServers.veyra` with absolute path resolution and environment variables (`DSH_HOME`, `VEYRA_HOME`).

2. **Proactive Context & Memory Hooks (Optional)**:
   Inject a `SessionStart` hook into `~/.claude/settings.json` that runs a Veyra bootstrap script to load active DSH memories, project ontology, and trust-checked constraints into Claude Code's session startup context:
   ```json
   {
     "hooks": {
       "SessionStart": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "node /absolute/path/to/veyra/scripts/session-bootstrap.mjs"
             }
           ]
         }
       ]
     }
   }
   ```

3. **User-Level Slash Commands**:
   Deploy Veyra-specific prompt slash commands in `~/.claude/commands/veyra-recall.md` or `veyra-remember.md` to let users trigger memory retrieval or curation directly inside Claude Code.

4. **Idempotency and Safety Guarantees**:
   - Implement backup discipline (`settings.json.veyra-bak`, `settings.json.veyra-last`) to protect user configurations.
   - Refuse to overwrite foreign MCP servers or non-Veyra hook commands without explicit user flags.
   - Support cross-platform path resolution and safe execution on Windows, macOS, and Linux.

---

## 4. Key Architectural Takeaways for Veyra

1. **Leverage Native CLI (`claude mcp add`)**: Rely on Claude Code's built-in MCP scope management rather than manual JSON hacking where possible, falling back to robust JSON updates for environment settings and hooks.
2. **Zero Repo Pollution**: Keep all global configurations in `~/.claude/` and `~/.claude.json`, ensuring user repositories remain pristine.
3. **Content-Based Ownership**: Always verify ownership via content/hash matching before modifying settings or hooks, ensuring safe uninstalls and upgrades.

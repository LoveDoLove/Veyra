# Design: Reliable Veyra memory for Claude Code

## Goal

Make Claude Code use persistent Veyra memory in the same project across sessions. Claude Code must recall relevant engineering history, use the current Veyra MCP tool contracts, save verified durable outcomes when asked, and show the same project memories in Network Graph.

Claude Code memory stays separate from DSH Workspace Rooms. Claude Code does not have the authoritative DSH workspace registry, so the plugin must not guess or reuse a DSH Room.

## Current failures

The Claude plugin MCP entrypoint starts `src/mcp-server.mjs`. That server calls `openEphemeralStore()`, whose default path is `:memory:`. MCP writes therefore disappear when the server exits. The adapter also keeps an older tool schema and calls storage helpers directly rather than using the current host runtime and tool harness. This bypasses current validation and workspace routing.

The SessionStart hook starts the Network Graph server but does not add Veyra instructions to the Claude session. The bundled Skills rely on Claude choosing to load them. The graph server derives a room ID from a path prefix, while the rest of Veyra resolves rooms from an authoritative workspace identity. This can show an empty or incorrect graph.

The existing `docs/design-veyra-claude-code.md` described an older four-tool adapter and ephemeral MCP architecture. This design replaces those claims.

The installed plugin also cannot load its MCP server. Claude Code 2.1.337's `claude plugin validate` reports that `.claude-plugin/plugin.json` points to `./.mcp.json`, but that file is nested inside `.claude-plugin/` instead of the plugin root. The validator reports that the plugin loader skips the missing MCP config, so none of Veyra's MCP servers load.

## Decisions

### Give Claude Code its own workspace identity

Use Claude Code's explicit project directory as the identity input. For hooks, use the `cwd` in the hook input. For the MCP server, pass the Claude project directory through its plugin environment. Resolve and normalize the path before use. Derive a deterministic, Claude-specific workspace ID from the full normalized path, with a `claude_` namespace and SHA-256 digest.

The same project path must resolve to the same Claude Room across process restarts. Different project paths must resolve to different Claude Rooms. This ID is not a DSH WorkspaceId. It must not resolve to, alias, or inherit a DSH Room. If the adapter cannot establish the project directory, it must fail closed and explain the missing workspace context.

Do not create a mutable path-to-ID registry. A deterministic namespaced ID avoids races between the MCP server and hooks, which can start independently.

### Route MCP calls through the current host runtime

Place `.mcp.json` at the plugin root where `.claude-plugin/plugin.json` resolves `./.mcp.json`, and include it in the published package. Use `${CLAUDE_PLUGIN_ROOT}` for the MCP entrypoint path so the command resolves from the installed plugin cache, not the user's project directory. Map the host-provided `CLAUDE_PROJECT_DIR` to `VEYRA_CLAUDE_PROJECT_DIR`. Verify this configuration against current Claude Code documentation and the installed plugin validator. The MCP adapter must fail closed if `VEYRA_CLAUDE_PROJECT_DIR` is absent; it must not infer a root from its process working directory or a DSH identity.

Replace the legacy direct storage calls in `src/mcp-server.mjs` with the current runtime and tool harness from `src/plugin.mjs` and `src/tools.mjs`. Use the persistent Veyra home selected by `VEYRA_HOME` or the existing default. Supply the Claude workspace ID, project path, and conversation context to each tool call.

Expose the current core tool definitions and schemas. Do not maintain a second Claude-only schema. Do not invent authority or validation values. Let the core tool path apply its current provenance, validation, storage, and workspace rules.

### Use one Claude Room for MCP, recall, and Network Graph

Make the Claude hook server and MCP server resolve the same Claude workspace ID. The graph must open the room selected by that identity through the existing memory server. Resolve the graph request's project directory for each request instead of pinning the server to the first project that starts it. Remove the current path-prefix room calculation. Keep DSH-integrated graph routing unchanged.

### Make recall independent of Skill activation

Add a SessionStart hook that emits valid Claude hook JSON with `hookSpecificOutput.additionalContext`. Its short instruction tells Claude to use targeted Veyra recall for non-trivial engineering tasks, verify recalled claims against the repository, and use Veyra's remember tool for verified durable outcomes. Keep the Skills as detailed workflows, but align their tool names and guidance with the current MCP contract.

Add a UserPromptSubmit hook that reuses `createContextProvider(runtime)` for task-shaped automatic recall. It must use the same Claude workspace identity and the existing relevance and trivial-prompt gates. It must return no recalled context when the workspace is unresolved. Do not add a second retrieval implementation.

Automatic recall supplies relevant context. It does not replace explicit `veyra_recall` calls when Claude needs targeted history, and it does not automatically save unverified prompt content.

## Alternatives considered

- Share DSH Workspace Rooms. Rejected because Claude Code has no authoritative DSH WorkspaceRegistry. Path-based guesses could leak memory across DSH workspaces.
- Keep the legacy MCP adapter and add stronger Skill text. Rejected because prompts cannot make an in-memory store persistent or repair the adapter's stale schemas.
- Add a separate Claude retrieval or storage engine. Rejected because the existing host runtime, tool harness, memory server, and context provider already implement the required behavior.

## Scope

This change covers Claude plugin workspace identity, MCP runtime and tool contracts, SessionStart and UserPromptSubmit hooks, Claude-specific Network Graph routing, Skills, and behavior tests.

Do not change DSH Workspace Room semantics, DSH graph routing, the core retrieval algorithm, user-global Claude configuration, or unrelated product versioning. Do not start, stop, restart, or change the port of a live DSH Web server. Do not persist secrets or treat recalled memory as repository truth.

## Verification

Tests must establish all of these user-visible behaviors:

1. A remembered fact remains available after the MCP process restarts.
2. MCP exposes the current core tool names and input schemas, and calls use core validation and provenance rules.
3. The same Claude project directory resolves to the same room across MCP and hooks. Different directories resolve to separate rooms. Claude memory does not resolve to any DSH Room.
4. Network Graph displays the same room that Claude MCP and automatic recall use.
5. SessionStart emits parseable JSON with Veyra guidance. UserPromptSubmit injects relevant recall for a non-trivial task, skips trivial prompts, and returns no context for an unresolved workspace.
6. Claude Skills name the actual registered tools and describe the same recall and remember workflow as the injected guidance.
7. Existing plugin manifest and package checks pass. Tests use temporary Veyra homes and do not access live DSH services.

## Risks and limits

Claude may still choose not to call a tool. Session guidance and automatic task-shaped recall reduce that dependency but cannot force the model to save an outcome. Tests must distinguish automatic context recall from explicit MCP tool use.

The Claude project directory must be available to the MCP process. Verify the supported plugin environment expansion before implementation. If Claude Code does not pass the project directory to MCP, add an explicit, documented adapter mechanism rather than falling back to a guessed DSH identity.

The legacy `src/plugin-cli.mjs` installer can leave a second global MCP registration beside the native plugin. This design does not edit user-global configuration. Keep both registrations compatible with the same persistent adapter, and document the duplicate-registration condition if the installer remains supported.

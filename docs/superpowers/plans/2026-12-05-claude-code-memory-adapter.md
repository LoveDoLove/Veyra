# Reliable Claude Code memory adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Claude Code memory persistent per project, recall useful Veyra context reliably, and show the same project room through MCP, hooks, and Network Graph.

**Architecture:** Give Claude Code a deterministic `claude_` workspace ID derived from its explicit canonical project root, separate from DSH identity. Put the MCP config where the native plugin loader finds it. Route MCP through `createHostRuntime()` and its existing tool harness, persist via `VEYRA_HOME`, and reuse `createContextProvider(runtime)` in a UserPromptSubmit hook. Resolve the Graph's project root per request and use the same room identity. Keep Skills aligned with registered tool definitions.

**Tech Stack:** Node.js ESM (`>=22.12.0 <25.0.0`), Claude Code plugin MCP and hooks, existing Veyra host runtime, memory server, tool harness, context provider, and Node test runner.

**Spec:** `docs/design-veyra-claude-code.md`

## Global Constraints

- Do not edit DSH core behavior or DSH Workspace Room semantics.
- Claude Code must use its own workspace identity. Never infer or reuse a DSH identity.
- Fail closed when the authoritative Claude project root or workspace cannot be resolved.
- Persist no secrets and do not treat recalled memory as repository truth.
- Do not change the retrieval algorithm or user-global Claude configuration.
- Do not start, stop, restart, or change the port of a live DSH Web server.
- Use temporary Veyra homes in tests. Do not access live DSH services.
- Do not change product versioning, commit, or release as part of this work.

## Review Focus

- MCP restarts may leave a record unreadable if the room identity or Veyra home changes. Test write, process exit, restart, and recall with the same project root and home.
- The installed Veyra plugin currently points at a missing MCP config path. Test the native plugin validator and package inclusion, not only JSON existence.
- Claude's MCP environment may not expose the project root through the assumed plugin variable. Verify the supported mechanism before adapter implementation; reject missing roots instead of guessing.
- Similar project paths and two simultaneous Graph requests could cross rooms. Test distinct roots and request-scoped routing.
- Core tool definitions may not map directly to MCP `inputSchema`. Compare names and schema fields and assert core validation/provenance behavior through actual calls.
- Hooks can receive malformed or incomplete input. Test valid JSON output and empty context for missing or unresolved workspace data.

---

### Task 1: Restore native plugin MCP discovery

**Files:**
- Create: `.mcp.json`
- Keep source unchanged but exclude from archive: `.claude-plugin/.mcp.json` (its removal was denied by the local permission gate)
- Modify: `package.json`
- Modify: `test/plugin-manifest.test.mjs`
- Reference: `.claude-plugin/plugin.json`, Claude Code 2.1.337 plugin validator and MCP environment behavior

**Interfaces:**
- Consumes: `.claude-plugin/plugin.json` `mcpServers` reference, Claude Code's `${CLAUDE_PLUGIN_ROOT}` and `${CLAUDE_PROJECT_DIR}` variables, and the current Veyra MCP entrypoint.
- Produces: A plugin-root `.mcp.json` included in the npm package. Its entrypoint resolves under `${CLAUDE_PLUGIN_ROOT}`. It passes `${CLAUDE_PROJECT_DIR}` as `VEYRA_CLAUDE_PROJECT_DIR` to the MCP process. Keep the manifest's `mcpServers` path consistent with the plugin root.

- [ ] **Step 1: Add failing manifest assertions** that require root `.mcp.json`, reject a missing manifest target, verify the MCP entrypoint resolves under the installed plugin root, verify project-root env wiring, and verify `package.json` explicitly includes `.mcp.json`, `.claude-plugin/plugin.json`, and `.claude-plugin/marketplace.json` without shipping the nested legacy `.mcp.json`.
- [ ] **Step 2: Run `node --test test/plugin-manifest.test.mjs` and `claude plugin validate .`.** Confirm the existing fixture fails because `.claude-plugin/plugin.json` refers to `./.mcp.json` but the file is nested at `.claude-plugin/.mcp.json`. Record any unrelated validator warnings separately.
- [ ] **Step 3: Move the MCP config** to the plugin root and make that the only packaged MCP config. Keep `.claude-plugin/.mcp.json` unchanged because file removal was denied; change the package file list from the `.claude-plugin` directory glob to explicit plugin manifest and marketplace files so the stale nested config is not shipped. Use `${CLAUDE_PLUGIN_ROOT}` for `src/mcp-server.mjs` and pass `${CLAUDE_PROJECT_DIR}` as `VEYRA_CLAUDE_PROJECT_DIR`.
- [ ] **Step 4: Verify the root mechanism** against current Claude Code documentation and the plugin validator. Confirm the validator reports `mcpServerEnv: veyra ["VEYRA_CLAUDE_PROJECT_DIR"]` and official docs support `${CLAUDE_PROJECT_DIR}` interpolation for stdio MCP config. Record whether the Veyra child process was observable; do not launch a model/API evaluation. Adapter code must fail closed when the env value is absent. If the docs or validator reject the mechanism, stop and update the design before adapter implementation.
- [ ] **Step 5: Run `claude plugin validate .`, `node --test test/plugin-manifest.test.mjs`, and `npm run pack:check`.** Confirm there is no missing MCP config error, the root config is included, and `.claude-plugin/.mcp.json` is excluded from the archive.

### Task 2: Define Claude workspace identity and host construction

**Files:**
- Create: `src/claude-workspace.mjs`
- Test: `test/claude-workspace.test.mjs`
- Reference: `src/plugin.mjs`, `src/workspace-resolver.mjs`, `src/rooms.mjs`, `test/helpers/room.mjs`

**Interfaces:**
- Consumes: `createHostRuntime({ config, workspaceRegistry, logger })` from `src/plugin.mjs`; registry records shaped as `{ id, path, sessionIds, title }`; `host.tools.execute(name, args, context)` requires `context.conversationId` and accepts `context.workspace` and `context.cwd`.
- Produces: `claudeWorkspaceId(projectRoot) -> string`; `createClaudeHost({ projectRoot, sessionId, config, logger }) -> { host, workspace, conversationId, cwd, dispose }`. The workspace record is the sole registry entry for this host and uses a stable Claude-specific ID. Resolve and canonicalize the explicit root before constructing the host. Reject missing, blank, or non-directory roots without falling back to `process.cwd()` or DSH state.

- [ ] **Step 1: Add failing tests** for stable ID on repeated calls and process-independent inputs, different IDs for different canonical roots, the `claude_` namespace, and rejection of absent/blank roots. Assert no identity path derives from DSH registry or process startup cwd.
- [ ] **Step 2: Run `node --test test/claude-workspace.test.mjs`.** Confirm the new behavior tests fail before implementation.
- [ ] **Step 3: Implement** `claudeWorkspaceId(projectRoot)` using canonicalized full path and SHA-256, and `createClaudeHost({ projectRoot, sessionId, config, logger })` using a one-entry workspace registry passed to `createHostRuntime()`. Pass the same canonical path as `cwd` and the opaque `sessionId` as conversation context. Use `VEYRA_HOME` or the existing runtime default; do not create a second store implementation.
- [ ] **Step 4: Add and run host behavior tests.** Assert that `host.tools.execute()` resolves the explicit Claude workspace, missing root fails closed, and two roots produce independent rooms under one temporary Veyra home. Dispose each host after use.
- [ ] **Step 5: Run `node --test test/claude-workspace.test.mjs test/host-runtime.test.mjs test/memory-server-safety.test.mjs`.** Confirm all pass without changing existing DSH resolver behavior.

### Task 3: Replace the legacy MCP adapter with persistent host tools

**Files:**
- Modify: `src/mcp-server.mjs`
- Modify: `.mcp.json` only if Task 1's verified root mechanism requires it
- Test: `test/mcp-server.test.mjs`
- Reference: `src/tools.mjs`, `src/plugin.mjs`, `src/claude-workspace.mjs`

**Interfaces:**
- Consumes: `createClaudeHost(...)` from Task 2; `host.tools.definitions()` and `host.tools.execute(name, args, context)`.
- Produces: MCP `tools/list` schemas projected from core definitions and MCP `tools/call` dispatch through the host tool harness. Preserve JSON-RPC stdio protocol and text content response shape. Keep runtime alive for the process lifetime and dispose it on clean shutdown.

- [ ] **Step 1: Add failing parity tests** in `test/mcp-server.test.mjs` that compare every exposed MCP tool name and `inputSchema` to `host.tools.definitions()` (including required fields, properties, and validation-relevant schema constraints). Assert there are no adapter-only tool definitions or invented authority/validation values.
- [ ] **Step 2: Replace the existing fixed 300 ms sleep in the MCP protocol test** with a bounded wait for both response IDs and a clean child-process shutdown. The baseline suite had one intermittent failure because the test asserted before the spawned server emitted both responses.
- [ ] **Step 3: Add a failing persistence test** that starts the MCP server with a temporary `VEYRA_HOME` and verified project-root configuration, calls the current remember tool, terminates the process, starts a new MCP process with the same home and root, then recalls the saved record. Also assert a second project root cannot recall the first project's room record.
- [ ] **Step 4: Run `node --test test/mcp-server.test.mjs`.** Confirm schema/persistence assertions fail against the legacy ephemeral adapter and the protocol test no longer depends on a fixed sleep.
- [ ] **Step 5: Replace** `openEphemeralStore()` and direct legacy helper calls with one `createClaudeHost(...)` per MCP process. Build MCP tool listings from `host.tools.definitions()` and dispatch calls to `host.tools.execute()`, passing the canonical Claude root, workspace record, and MCP session/conversation ID. Keep failures represented as MCP errors and preserve the existing JSON-RPC framing.
- [ ] **Step 6: Update MCP integration tests** to assert current core validation and provenance behavior through `tools/call`, not merely schema appearance. Include invalid arguments and a valid remember/recall sequence. Ensure the tool response does not claim validation or authority not supplied by the core result.
- [ ] **Step 7: Run `node --test test/mcp-server.test.mjs test/claude-workspace.test.mjs`.** Confirm persistence across actual process restart and tool parity.

### Task 4: Add reliable SessionStart and task-shaped UserPromptSubmit hooks

**Files:**
- Create: `hooks/session-start.mjs`
- Create: `hooks/user-prompt-submit.mjs`
- Modify: `hooks/hooks.json`
- Test: `test/claude-hooks.test.mjs`
- Reference: `src/claude-workspace.mjs`, `src/context.mjs`, `.claude-plugin/plugin.json`

**Interfaces:**
- Consumes: Claude hook JSON from stdin; SessionStart's `cwd`; UserPromptSubmit's `cwd`, `session_id`, and prompt text; `createClaudeHost(...)`; `createContextProvider(host.runtime)` from `src/context.mjs`.
- Produces: SessionStart JSON with `hookSpecificOutput.additionalContext`; UserPromptSubmit JSON containing the existing context-provider result in Claude's supported additional-context field, or a valid empty/no-context response. Do not implement another retrieval path.

- [ ] **Step 1: Add failing hook tests** that invoke each executable with JSON stdin and parse stdout as exactly one JSON object. Assert SessionStart adds short Veyra guidance for non-trivial engineering recall, repository verification, and verified durable remembering. Assert UserPromptSubmit returns relevant automatic recall for a task prompt, returns no recalled context for a trivial prompt, and returns no recalled context for absent or unresolved `cwd`.
- [ ] **Step 2: Run `node --test test/claude-hooks.test.mjs`.** Confirm tests fail before hook implementation.
- [ ] **Step 3: Implement SessionStart** with the exact event schema expected by Claude Code and short instructions; retain existing Graph server startup behavior in `hooks/hooks.json`. Do not make hook guidance imply that automatic context replaces targeted `veyra_recall`.
- [ ] **Step 4: Implement UserPromptSubmit** to parse the hook input at the boundary, create a Claude host from explicit `cwd` and `session_id`, and call `createContextProvider(host.runtime)` with an assemble context whose `agent` has the explicit `workspace`, canonical `cwd`, and `session: { id: session_id, deriveMessages: () => [{ role: 'user', content: prompt }] }`. This feeds the hook prompt through existing `queryFromAssemble()` and `queryTextFromMessage()` behavior. Emit valid hook JSON, dispose the host, return no recall if the root cannot be resolved, and never save prompt text automatically.
- [ ] **Step 5: Register both hook events** in `hooks/hooks.json` with packaged, executable Node entrypoints. Preserve existing SessionStart process startup and avoid global configuration changes.
- [ ] **Step 6: Run `node --test test/claude-hooks.test.mjs test/plugin-manifest.test.mjs test/plugin.test.mjs`.** Confirm JSON validity, event registration, recall gates, and unchanged DSH plugin tests.

### Task 5: Route Network Graph requests through the same Claude Room

**Files:**
- Modify: `scripts/serve-ui.mjs`
- Modify: `src/webui.mjs` only if request-scoped runtime integration requires an adapter boundary
- Test: `test/claude-graph.test.mjs` or `test/webui.test.mjs`
- Reference: `src/claude-workspace.mjs`, `src/memory-server.mjs`, `src/webui.mjs`

**Interfaces:**
- Consumes: explicit per-request `cwd`, `createClaudeHost(...)`, and existing `handleVeyraHttp(runtime, req, res)`.
- Produces: Graph, record, and search requests scoped to the Claude room selected by the request's canonical root. Resolve each request independently; never pin all requests to the first root served.

- [ ] **Step 1: Add failing HTTP behavior tests** with two temporary project roots and one temporary Veyra home. Write a record through MCP/host tools for root A and assert Graph for root A sees it. Assert root B cannot see it. Assert missing `cwd` returns the existing workspace-unavailable response and no fallback occurs.
- [ ] **Step 2: Add a concurrent-request test** that requests Graph for roots A and B through the same listener and asserts each response contains only its own room data. This pins per-request selection and catches mutable shared identity.
- [ ] **Step 3: Run the new Graph tests and existing `node --test test/webui.test.mjs`.** Confirm the old path-prefix identity fails the new shared-room and isolation assertions.
- [ ] **Step 4: Replace** the standalone server's path-prefix room calculation with a request-scoped Claude host created from the explicit request `cwd`; call the existing HTTP handler and dispose request-owned host resources after the response has completed. Do not change DSH-integrated graph routing or introduce fallback to startup cwd for room selection.
- [ ] **Step 5: Verify Graph, record, and search endpoints** use the same per-request stores and unresolved paths fail closed. Ensure response lifecycle and store cleanup are covered by tests.
- [ ] **Step 6: Run `node --test test/claude-graph.test.mjs test/webui.test.mjs test/claude-workspace.test.mjs`.** Confirm sharing across MCP/hooks/Graph for an identical root and isolation for distinct roots.

### Task 6: Align Claude Skills with current tool names and workflow

**Files:**
- Modify: `skills/veyra/SKILL.md`
- Modify: `skills/veyra-memory-bootstrap/SKILL.md`
- Modify: `skills/veyra-memory-curation/SKILL.md`
- Modify: `src/skills.mjs` only if its embedded content or registration metadata differs from the source Skills
- Test: `test/skills.test.mjs`
- Test: `test/memory-curation-skill.test.mjs`

**Interfaces:**
- Consumes: registered MCP names and descriptions from the current core definitions, plus SessionStart guidance from Task 4.
- Produces: Claude Skills that use actual namespaced Veyra tools and current argument contracts, instruct targeted Recall for non-trivial work, verify recalled claims against repository truth, and remember only verified durable outcomes.

- [ ] **Step 1: Add/update behavior assertions** to verify bundled Skills name actual registered tools and do not teach stale MCP arguments or unsupported validation/authority claims. Cover the mandatory recall and repository-truth guidance without requiring Claude to load a Skill for automatic recall.
- [ ] **Step 2: Run `node --test test/skills.test.mjs test/memory-curation-skill.test.mjs`.** Confirm the stale-name/contract checks fail where appropriate.
- [ ] **Step 3: Update source Skills** to match the current core tools and parameters. Keep detailed bootstrap/curation workflows in Skills; keep injected SessionStart guidance concise. Preserve existing safety rules and Veyra health references.
- [ ] **Step 4: Verify** `src/skills.mjs` is either generated from or consistent with the source Skills. Update only if its bundled definitions are duplicated and stale; do not introduce another copy of tool contracts.
- [ ] **Step 5: Run `node --test test/skills.test.mjs test/memory-curation-skill.test.mjs test/claude-hooks.test.mjs`.** Confirm Skills parity and the independent hook recall path.

### Task 7: Verify plugin manifests, package contents, and end-to-end behavior

**Files:**
- Modify: `.claude-plugin/plugin.json` and root `.mcp.json` only where needed for verified adapter environment/configuration
- Modify: `package.json` only if Task 1's archive check finds a gap
- Modify: `test/plugin-manifest.test.mjs`
- Test: `test/mcp-server.test.mjs`, `test/claude-hooks.test.mjs`, `test/claude-graph.test.mjs`, `test/skills.test.mjs`

**Interfaces:**
- Consumes: adapter, hooks, Graph routing, Skills, and root MCP config from Tasks 1–6.
- Produces: packaged Claude plugin with resolvable MCP and hook entrypoints, complete test coverage for design behaviors, and passing repository package checks.

- [ ] **Step 1: Add or complete an end-to-end test** using temporary homes that exercises host/MCP write, process restart, hook recall, and Graph visibility for one project, then verifies a second project remains isolated. Do not rely on live Claude or DSH services; use a child-process MCP boundary and the real hook and HTTP adapter entrypoints.
- [ ] **Step 2: Run focused suites** with `node --test test/claude-workspace.test.mjs test/mcp-server.test.mjs test/claude-hooks.test.mjs test/claude-graph.test.mjs test/skills.test.mjs test/memory-curation-skill.test.mjs test/plugin-manifest.test.mjs test/webui.test.mjs`.
- [ ] **Step 3: Run the full suite** with `npm test`.
- [ ] **Step 4: Run package verification** with `npm run pack:check`. Confirm the archive includes root `.mcp.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, all hook scripts, source adapters, and Skills; it must not include the stale nested `.claude-plugin/.mcp.json` or temporary test data.
- [ ] **Step 5: Review `git diff --check` and the final diff.** Confirm no DSH core semantics, global Claude config, retrieval algorithm, version, or live DSH Web state changed. Do not commit or release.

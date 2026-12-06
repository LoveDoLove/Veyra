## [0.9.5] - 2026-12-06

### Changed

- **Shared memory rules now live in one place.** Search-text construction, evidence-path normalization and merging, and the workspace cwd fallback each had two or three copies; they now live in `src/text.mjs`, `src/diff.mjs` and `src/ids.mjs`. Behavior is unchanged and the full suite passes.
- **Repository hygiene.** Removed seven unreferenced helpers, two unused scripts and five retired root research drafts. `docs/` now lists all twelve tools, including `veyra_graph`, and `AGENTS.md` is reduced to rules and routing.

## [0.9.4] - 2026-12-06

### Fixed

- **The Network Graph read a different memory store than the MCP server wrote.** The WebUI server, the plugin CLI and the seed script defaulted to `~/.veyra`, while the MCP server and the session hooks resolve `$DSH_HOME/veyra` through `resolveVeyraHome`. Every entrypoint now calls the resolver, so records written in a session appear in the graph. A store created earlier under `~/.veyra` is not read by default; set `VEYRA_HOME=~/.veyra` to keep using it (see `docs/reference/configuration.md`).

### Changed

- `src/store.mjs` now documents the active `rooms/` and `central/` layout instead of the dormant `projects/` and `reusable/` paths, and `src/commands.mjs` drops an unused resolver import.

## [0.9.3] - 2026-12-06

### Added

- **Bundled `/veyra:graph` plugin command.** The Claude Code plugin ships `commands/graph.md`, so `/veyra:graph [project path]` starts the Network Graph server when it is not already running and reports its URL. It is the only graph entry point; nothing is installed outside the plugin.

### Fixed

- **`veyra graph` and the `veyra-graph` bin exited without doing anything.** `scripts/open-graph.mjs` called `fs.realpathSync` without importing `fs`, and the entry-point check swallowed the error. Entry detection now uses `realpathSync` from `node:fs`, the URL is always printed, and a missing `argv[1]` no longer logs a warning.
- **Network Graph became a dead end without a workspace.** The sidebar tab and the page now handle an unavailable workspace context: the page names the resolver failure and offers `Choose workspace` / `Retry`, and the tab can choose a workspace in place.

## [0.9.2] - 2026-12-06

### Fixed

- **MCP tool schemas.** Tool parameters are mapped to standard JSON Schema `inputSchema`, which the Claude Code MCP client requires.

## [0.9.1] - 2026-12-06

### Fixed

- **Claude Code hook validation.** The SessionStart hook response includes `hookEventName` inside `hookSpecificOutput`, as Claude Code requires.

## [0.9.0] - 2026-12-05

### Added

- **Native Claude Plugins support.** Added `.claude-plugin/plugin.json`, the marketplace manifest, the root `.mcp.json`, the SessionStart hook, and bundled skills, so Veyra installs with `/plugin install veyra@veyra`.
- **Stable Claude Code memory and recall.** The MCP server runs on the persistent host adapters with workspace and conversation context instead of the earlier ephemeral store.

## [0.8.12] - 2026-12-04

### Added

- **Standalone Network Graph Server & CLI (`veyra graph`).** Added `scripts/serve-ui.mjs` and `scripts/open-graph.mjs` to serve Veyra's interactive Network Graph WebUI on port 19876, avoiding port collisions.
- **Maintenance CLI Commands (`veyra init`, `veyra index`, `veyra sync`).** Added workspace initialization, code intelligence index checking, and synchronization commands to the global CLI manager.

### Fixed

- **MCP Tool Argument & Error Propagation.** Added robust argument fallback (`params?.arguments || {}`) and JSON-RPC error propagation (`sendError`) in `src/mcp-server.mjs` to eliminate silent tool execution failures in Claude Code.
- **Dynamic Version Resolution.** Replaced hardcoded version strings in MCP server info with dynamic `packageVersion()` reading from `package.json`.

## [0.8.11] - 2026-12-04

### Added

- **Claude Code Native Support & MCP Stdio Server.** Added `src/mcp-server.mjs` exposing all 12 Veyra tools via Model Context Protocol (MCP) over stdio.
- **Global CLI Plugin Manager (`veyra plugin install claude`).** Added `src/plugin-cli.mjs` supporting automated registration, atomic backups (`.veyra-bak`), and symlink-robust shim resolution for Claude Code (`~/.claude.json`).
- **Automated E2E Testing.** Added `scripts/test-veyra-end-to-end.mjs` for testing CLI installation, MCP protocol handshake, tool execution, and cleanup.

## [0.8.1] - 2026-12-04

### Removed

- **OpenCode integration.** Removed OpenCode adapter, plugin directory, tests, and documentation, keeping Veyra focused purely on DSH and core memory features.

## [0.8.0] - 2026-12-01

### Fixed

- **`veyra_change_impact` routed as a write when it writes.** Creating freshness candidates persists observation records, so the call now selects `UPDATE` instead of `INSPECT` when `createCandidates` is true; bare inspection stays `INSPECT`. Previously a read-labelled operation could persist candidates.

## [0.7.0] - 2026-11-22

### Added

- **Function-level evidence anchors (`symbol`, `startLine`, `endLine`).** Evidence anchors now support function-level granularity alongside file-level and URI-only anchors. Schema validation in `src/learn.mjs` enforces all-or-none presence of function fields, requires `path`, validates positive line integers, and enforces `startLine <= endLine`.
- **Opt-in structured retrieval trace (`trace: true`).** `hybridRetrieve` and `veyra_recall` accept an optional `trace` boolean parameter that returns the real execution path (candidate pool size, dimensional score breakdown in `rankRecords`, assembly steps, and final selected IDs). Off by default with zero runtime overhead.

### Changed

- **Evidence precision scoring calibrated.** Precision (location accuracy) is strictly separated from reliability (test verification). Tested files (`path` + `note: 'test-passed'` on the same item) score 0.8; function-level anchors (untested) score 0.7; file-level anchors score 0.6; URI-only anchors score 0.1. Cross-item outcome aggregation is rejected. `tests-touched` is classified as file-adjacent (0.6) rather than tested (0.8).
- **`evidenceSupportGrade` documentation updated.** Clarified that URI-only anchors (0.1) map to Grade 0, while file-level and function-level anchors (>= 0.6) map to Grade 2 (or Grade 3 with high confidence). Grade 1 is preserved for future intermediate tiers.

### Backward Compatibility

- Existing memories with file-level (`{path, note}`) or URI-only (`{uri, note}`) anchors continue to work without migration or schema changes. All existing recall and ranking contracts remain byte-identical when `trace` is false or omitted.

### Fixed

- The packaged-size figure in `README.md`, `README.zh-CN.md`, `docs/WHITEPAPER.md` and `docs/WHITEPAPER.zh-CN.md` is corrected from 273.3 kB to 273.1 kB. The 0.6.0 figure was read from `npm run pack:check`, which packs the working copy; two shipped files (`src/evolve.mjs`, `src/text.mjs`) hold CRLF on disk and LF in git, so that pack is 343 bytes larger than the artifact the registry actually publishes. The published `0.6.0` tarball is 273103 bytes (273.1 kB), and it is byte-identical to a `git archive` export of the tag. Measure from `git archive`, never from the working copy.

## [0.6.0] - 2026-11-13

### Changed

- **The bundled skill set is now three skills, with a sharper boundary.** `legacy-onboarding`, `memory-review` and `memory-maintenance` are replaced by `veyra-memory-bootstrap` (first contact with an unfamiliar repository, and explicit "init memory" requests: assessment, progressive investigation depth, evidence-first extraction, Project Memory Baseline) and `veyra-memory-curation` (one skill, two modes — capture mode audits what memory already holds or what this session produced, maintain mode applies lifecycle actions when the user explicitly asks). `veyra` is unchanged. The merge removes the routing ambiguity between reviewing memory and maintaining it: bootstrap owns building a baseline, curation owns records that already exist. Safety invariants are carried over verbatim — candidate ≠ truth, similarity is not authority, canonical is never self-granted, health findings are never authorization, at most 10 lifecycle actions per run, inspect before acting, contradictions stay visible.
- `BUNDLED_SKILL_DEFINITIONS` in `src/skills.mjs`, the on-disk `skills/` tree, the skill tests, and the references in `docs/reference/tools.md`, `docs/reference/memory-model.md`, `docs/agent-guides/codebase-map.md` and both whitepapers are updated together; the frontmatter-parity and bundled-count assertions moved with them.
- The packaged size and file count move with the skill set, so the four documents that quote them are re-measured in the same change: 273.3 kB across 51 files (from 274.3 kB across 52). `docs/agent-guides/codebase-map.md` also carried a stale test-file count of 75 against 119 in the tree.

## [0.5.0] - 2026-11-13

Two changesets. Both attack the same complaint: the agent under-uses Veyra's
own instructions. The injected policy used to bury the proactive recall rule
under 30+ prohibition lines and even opened with an excuse to skip it; the
bundled skills had no friendly entry for the most common request of all,
"init memory".

### Fixed

- **The injected policy now leads with a hard proactive-recall trigger.** `GUIDANCE_TEXT` (`src/context.mjs`) opens with a first-action rule: call `veyra_recall` once with a targeted query before writing, searching, or editing any code for a new task; non-trivial means a bug fix, feature work, refactor, architecture change, dependency choice, or debugging of unexpected behavior. The old opener ("A recall snapshot may already be injected") — which gave the model an excuse to skip its own recall — is replaced by the statement that the keyword-matched snapshot never substitutes for a targeted call. All existing invariants and tested strings are unchanged.
- **The skills gain an explicit init-memory path.** `legacy-onboarding`'s frontmatter and trigger table now match init / initialize-memory phrasing, and a new Init mode workflow treats building the baseline as the task itself: recall first, Discover at Standard depth, extract the 4-Part baseline (4–8 records), ground every record, record with `veyra_remember` under the usual invariants, and report ids, checklist answers, and held items. `memory-review` and `memory-maintenance` route init requests to `legacy-onboarding` instead of absorbing them. Frontmatter and `BUNDLED_SKILL_DEFINITIONS` stay in sync.
- **README and README.zh-CN.md no longer claim the agent "never has to remember to search".** The recall row now states both layers: automatic injection plus the required first-action `veyra_recall`, and `docs/reference/tools.md` mentions Init mode for `legacy-onboarding`.

## [0.4.0] - 2026-11-13

One changeset. The Network Graph page is rebuilt as a 3D observatory: a canvas scene replaces the flat SVG view, and the page gains a workspace switcher so the user can move between workspaces without leaving the tab.

### Added

- **A 3D observatory view for the Network Graph.** `graphPage()` now serves a canvas scene with a yaw/pitch camera, perspective divide, depth-sorted drawing, a starfield, and authority strata that place canonical, derived, and candidate records in three nested shells. Labels render only for hovered or selected nodes, so a bounded 40-node graph stays readable. The flat SVG page is gone.
- **A glass HUD around the scene.** A workspace chip, an omnibox (Ctrl/Cmd+K) that searches records and workspaces, stat cells, a legend, tool toggles, and a slide-in record inspector. A command palette offers the same routes with the keyboard.
- **`GET /veyra/workspaces`.** A read-only endpoint over `resolver.list()` that serves workspace metadata (`id`, `title`, `path`). It opens no room store, so listing workspaces cannot leak one workspace's memory into another, and it keeps `null` (registry unreadable) distinct from `[]` (no workspaces).
- **Workspace switching in the page.** The chip and the palette reload the graph with the chosen workspace's `cwd`. The fail-closed contract is unchanged: every data route still requires an explicit `cwd` and answers 409 `WORKSPACE_CONTEXT_UNAVAILABLE` without one. `sessionId` still never serves as workspace proof.

## [0.3.1] - 2026-11-12

Two changesets. A contract audit against the official DSH plugin documentation removes every declaration the Host never reads, or replaces a guess with the authoritative source; no Veyra feature is dropped. The documentation set then gains the front doors it was missing, so a first-time contributor or a security reporter has a route from the README to the rules that actually govern a change.

### Fixed

- **DSH version support now lives in `engines.dsh`, the only field the Host gates on.** The `dsh.compatibility` block (`dshReleases`, `dshVersions`, `nodeVersions`) is gone: `evaluatePluginCompatibility` reads `engines.dsh` and returns alone when it is present, consulting `@deepseek-ai/dsh*` peer ranges only when it is absent — so the old block gated nothing. The same range `>=0.1.2-rc.1 <0.3.0-0` moved to `engines.dsh` unchanged, and `test/compatibility.test.mjs` now pins that precedence with negative controls for both paths.
- **`Config` carries the native Schemastery brand.** `isNativeConfigSchema` requires `Reflect.get(value, Symbol.for('schemastery')) === true` alongside a string `type` and object `meta`; without the brand the Host reported `status: 'unsupported'` and fell back to loose validation. `src/config.mjs` now marks the root and both field nodes. The brand is a symbol key, so it stays invisible to `toJSON()`/`JSON.stringify` and the zero-dependency design is unchanged.
- **`Config` reaches the Host through the named export, not `apply.Config`.** `configOf` does `Reflect.get(plugin, 'Config')` on the module namespace, which already exposes the export from `src/config.mjs`; the assignment inside `apply()` was dead weight and is removed.
- **The graph tab fails closed instead of guessing a workspace.** `resolveActiveWorkspaceCwd` returned a cwd derived from `face.active`, an accessor `IWorkspaces` does not have (`items`/`archivedSessionIds`/`pinnedSessionIds`/`state`/`phase`/`error` only). The tab is always a `session`-scoped keyed seat, so `ui-session`'s `BUILTIN_SOURCE` always supplies `sessionId`; without it the tab now renders its "Workspace context unavailable" state rather than inventing a match.

### Changed

- **`dsh.client.inject` no longer names `@deepseek-ai/dsh-client-ui-slots`.** Inject values are package-name edges between `dsh.client` graph rows, and `ui-slots` is a baseline module of the browser module map that declares no `dsh` field and is not installed — the edge was permanently unsatisfiable and silently skipped. `slots` remains a runtime `inject` name, which is how the shipped `open-in-app` and `message-feedback` plugins use it.
- **`docs/agent-guides/release-and-packaging.md` records the `engines.dsh` rule** and states that `dsh.compatibility` has no reader.
- **`README.md`, `README.zh-CN.md`, and `docs/README.md` index the new files**, and `docs/README.md` gained a "Project policy and history" section for the root-level documents that GitHub and npm conventions expect at the root.
- **Four measured figures corrected** against `npm test` and `npm run pack:check`: 1171 to 1173 tests, and 275 kB to 263.8 kB packed (measured, 52 files). A stale number in a project that sells evidence is a defect.

### Added

- **`SECURITY.md`.** Supported versions, the exact storage layout under `$DSH_HOME/veyra/`, what the redaction pass does and does not cover (eight patterns, three of them validator-gated so an ordinary number survives unchanged), the threat model with explicit in-scope and out-of-scope lists, and a single disclosure route: GitHub private vulnerability reporting, which is now enabled on the repository.
- **`CONTRIBUTING.md`.** A front door that routes to `AGENTS.md` and to the development-workflow and testing-and-verification guides rather than restating them, states the real verify commands, and records the commit and documentation-parity rules.
- **Issue and pull request templates.** `.github/ISSUE_TEMPLATE/` holds a bug report that asks for the DSH and Node versions plus `/veyra` and `/veyra health` output, a feature request that asks for the problem before the solution, and a `config.yml` that disables blank issues and routes security reports to the private advisory form and usage questions to the troubleshooting guide. `.github/pull_request_template.md` asks for the real test counts and includes the documentation-parity checklist item.

## [0.3.0] - 2026-11-12

Two changesets. Codebase Memory becomes an optional plugin Veyra loads through a bridge, which is breaking for a host that relied on Veyra to provide `cbm_*`. The autonomous memory loop then closes: capture stops inventing evidence, a recall dispatch becomes observable, repeated recall gets cheaper, and a restated root cause merges.

The memory changes are verified mechanically. Nothing here claims a model-level effect; that needs the paired experiment, not this release.

### Changed

- **Veyra loads and runs without Codebase Memory installed.** Code Intelligence now enters through `src/cbm-bridge.mjs`, the only file that names the `@lovedolove/dsh-codebase-memory-mcp` specifier. The bridge resolves the package at runtime and degrades to a frozen stub when it is absent, so a missing or failing bridge can no longer break `apply()`: the engine becomes the null engine, and degradation is visible in `veyra_code_status` output and in the recall context. Memory, recall, the Observatory, slash commands, and hybrid search are unaffected.
- **The six `cbm_*` tools belong to the Codebase Memory plugin.** Veyra no longer registers `cbm_projects`, `cbm_search`, `cbm_snippet`, `cbm_trace`, `cbm_arch`, or `cbm_search_code` — the plugin that ships them registers them from its own `apply()`. Veyra defines **11** `veyra_*` tools instead of 17 tools in total.
- **The `codebase-memory` skill moved out.** Veyra ships **4** bundled skills (`veyra`, `legacy-onboarding`, `memory-review`, `memory-maintenance`); the Codebase Memory skill now ships with CBM's own plugin.
- **CBM is declared as an optional peer, not a dependency.** `dependencies` is empty; `@lovedolove/dsh-codebase-memory-mcp` is in `peerDependencies` with `peerDependenciesMeta.optional = true`, and in `devDependencies` for CI. This buys **load safety, not removal**: pnpm installs optional peers by default, and a DSH profile that already declares CBM keeps it installed. Nothing is uninstalled by this change, and Code Intelligence keeps working wherever CBM is present.
- **Minimum Node raised to `>=22.12.0 <25.0.0` (from `>=22.5.0`).** The bridge loads CBM with an unflagged `require(esm)`, which starts at Node 22.12.0; below that floor the bridge would silently degrade to the stub while `engines` claimed support. `node:sqlite` (22.5) still sets the lower bound for the memory layer.
- Documentation and `AGENTS.md` now describe this shape: CBM as an optional plugin-backed peer that Veyra loads through the bridge, not a runtime dependency Veyra imports throughout `src/`.

- **Repeated recall gets cheaper.** The third and later renders of an identical record set keep each record's header and every warning line, and drop body, evidence and causal detail. Warnings survive on purpose: a record whose anchored file changed must still show `⚠️ trust: REVIEW_REQUIRED`, and a header-only form silenced exactly that.
- **Restated root causes merge.** The write gate compares the `Root cause:` facet instead of the whole claim, because whole-claim similarity over the live room topped out at 0.143, well under the 0.35 conflict floor. Identical causes score 1.000, a rewording 0.727-0.909, different causes at most 0.278. `CONFLICT` is never overridden, and a record with no facet never matches.
- **`bash` writes are modification evidence.** `>`, `>>`, `tee` and `sed -i` targets count as changed files. A redirect inside quotes does not, because a path that was merely mentioned must never become evidence.
- `devDependencies` pin `@lovedolove/dsh-codebase-memory-mcp` at `^0.1.10`, the baseline the tests assert. The peer range stays `^0.1.6`, because Veyra works with either; only the missing-executable warning is version-dependent.

### Added

- **`veyra_recall` reports the dispatch it performed.** Every tool call returns a `generationEventId`, and its generation evidence entry records `delivery: DELIVERED` with `source: tool-dispatch`. Only the tool path can be `DELIVERED`: the ambient context provider stays `NOT_VERIFIED`, because nothing in DSH proves a model received the text.
- **`veyra_feedback` can name the recall it judges.** A `generationEventId` parameter links an outcome to the dispatch that surfaced the record, and the result reports `attribution: explicit_linked` or `none`. An id that is not in the retained log links nothing.
- **Turn end records a non-causal outcome signal** (`veyra_apply_auto_outcome_v1`). A turn whose own runner output passes records `PLAUSIBLE_CORRELATION` against the last delivered record set; a failing run records `CONTRADICTED`. The signal never touches confidence, validation, or authority: a local test observation is not a model receipt.
- `test/eval-autonomy-cycle.mjs` reports the loop end to end: delivery coverage, merge rate, distinct recall sets, prose symbol leaks, and characters per turn. It is a test harness, not shipped code.

### Fixed

- **Prose no longer produces symbol evidence.** `extractSymbols` requires a code shape after the identifier, so a sentence such as "the const body line" yields nothing. Symbol-only evidence had been setting `confidence: medium` on records with no real anchor.
- **Symbol-only evidence is not grounding.** A `sym:` note no longer satisfies the write gate's grounding check. A real path, uri or anchor is required, or a note that is not a symbol reference.
- **An unavailable Code Intelligence layer no longer fabricates a freshness reason.** A record whose path cannot be resolved because the bridge is absent now reports `unverifiable` and classifies as insufficient evidence, instead of claiming the path was outside the repository and escalating to stale.
- **A broken Codebase Memory install warns once.** A missing package stays silent; a package that is present but fails to load warns through the plugin log. That is the difference a user needs to see, and the two cases were previously indistinguishable.

## [0.2.1] - 2026-11-11

### Fixed

- **Network Graph sidebar tab now resolves its own workspace.** The tab is registered into a session-scoped keyed seat (`sidebar.right.pane.tab`), so DSH hands each tab instance its own `sessionId` through the session slot binding. `client.js` previously ignored that prop and looked up a controller-wide "active session" instead — an API the workspace controller does not expose — so every tab, including a background one, resolved the same workspace cwd or none at all. Each tab now maps its own `sessionId` through `workspaces.list` (`WorkspaceView.sessionIds` → `WorkspaceView.path`) and puts that path in the iframe URL.
- **A session no workspace row claims fails closed.** The tab renders the explicit "Workspace context unavailable" state instead of borrowing whichever workspace the controller last marked active. The session id itself never enters the iframe URL, and workspace identity is still the `WorkspaceView` row — never a guessed path or a session id alone.

### Added

- `client.js` exports `__resolveWorkspaceCwdForSession` as a test seam alongside the existing `__resolveActiveWorkspaceCwd`, and `docs/architecture-graph.md` documents the session-scoped seat and the `sessionId → workspace cwd` mapping.

## [0.2.0] - 2026-11-10

The Memory Server rewrite: memory is now owned by an explicit server with per-workspace rooms, a governed router, and Central Memories reachable only by promotion. This is a deliberate clean break — there is no migration, no fallback, and no compatibility mode from the pre-rooms layout.

### Added

- **Memory Server** (`src/memory-server.mjs`). One instance per Cordis plugin lifecycle, owning a workspace resolver, a memory router, one private Memory Room per DSH workspace, one shared Central store, and governed promotion between them. It runs no daemon, timer, or background job, and every failure path degrades to an empty result instead of throwing into the agent loop.
- **Workspace rooms** (`src/rooms.mjs`, `src/workspace-resolver.mjs`). A room is a DSH `WorkspaceId` — `w_<id>`, never a filesystem path — so two workspaces opened on the same repository are two rooms with separate memory. Storage is `$DSH_HOME/veyra/rooms/<roomId>/memory.db`, with a hashed form for ids that are not filesystem-safe so a workspace id can never traverse out of `rooms/`.
- **Governed router** (`src/memory-router.mjs`). Every memory operation is a dotted id (`recall.auto`, `recall.manual`, `learn.auto`, `write.manual`, `promote`, `forget`, `health`, …) checked against an explicit workspace/central access table. An operation always needs a resolved workspace binding; a request may never name a room or workspace other than the resolved one; automatic learning writes only the resolved room; unknown operations and unknown targets fail closed.
- **Central promotion** (`src/promotion.mjs`). Promotion is the only path into Central Memories. Content-hash matches link to an existing record instead of duplicating it, and `canonical` still requires an explicit instruction.
- **Automatic learning and automatic recall** wired through the server, so tools, `/veyra` commands, the WebUI, the file watcher, and the ambient context provider all share one resolver.

### Changed

- **Workspace resolution fails closed.** Resolution order is session id → exact path → path containment → fail; there is no path-keyed fallback. Without a usable workspace registry, memory is unavailable with `VEYRA_MEMORY_UNAVAILABLE` rather than being served from a guessed store. The resolver exposes a three-state registry diagnostic (`available` / `absent` / `unavailable`) instead of collapsing a fault into a permanent condition.
- **Modification evidence is what actually changed a file** (`src/observe.mjs`, `src/understand.mjs`). Only tools that can mutate files — `edit`, `write`, `str_replace_editor`, and a `run_code` call whose description or code targets edit/write — contribute modified files. A `read`, `grep`, or `glob` is recorded as activity, and a path mentioned merely in prose never becomes modification evidence.
- **The learning gate reads text, not formatting** (`src/understand.mjs`). Command-style text is stripped of list markers and Markdown task checkboxes before the claim classifier runs, so the same instruction is judged identically whether it arrives as prose, as a `- ` bullet, as a `1.` list, or as a `- [ ]` task item. A checkbox is not a way around the gate.
- **Causal facets survive identifiers.** Facet extraction no longer stops at a `.` that belongs to a filename such as `src/codec.mjs`, and clips long text at a sentence boundary.
- **Evidence anchors are repository-relative** in Central Memories, so a promoted anchor is re-verified against whichever repository reads it rather than being frozen to the originating checkout's absolute path.
- **Test outcomes fail closed.** A suite is only treated as passing when its output actually evidences passing; an unreadable or failing preview yields `test-failed` and never stamps `verified-test`.
- **WebUI** reports `409 VEYRA_WORKSPACE_UNAVAILABLE` instead of serving an unresolved workspace.

### Removed

- **Legacy memory layout.** `projects/` and `reusable/` are no longer read, written, migrated, merged, or deleted; the legacy resolver mode, the migration command, and the quarantine flow are gone. Pre-rooms directories that already exist on disk are left untouched and unread.
- **Migration and quarantine commands** (`/veyra migrate`, `/veyra quarantine`).

### Compatibility

- Runtime: Node `>=22.5.0 <25.0.0`. No new runtime dependencies; the only declared dependency remains `@lovedolove/dsh-codebase-memory-mcp`.
- Upgrade note: **existing pre-0.2.0 memory is not carried forward.** Memories learned under `projects/` stay on disk and are not imported. This is intentional — room identity cannot be reconstructed from a path without guessing which workspace a record belonged to.

### Tests / verification (local, verified 2026-11-10)

- Full suite: **1110 tests, 1110 pass, 0 fail** (`node --test test/*.test.mjs`).
- `test/m191-evidence-integrity.test.mjs`: 24 tests covering 13 formats (prose, dash/star/plus/numbered/numberedParen lists, and 7 Markdown task-checkbox variants).
- `scripts/m191-mutations.mjs`: 14 mutations, 14 caught, source restored byte-for-byte.
- `scripts/m188-mutations.mjs`: governed-activation mutations, all caught.
- Isolated DSH home: `dsh plugin --profile web add @lovedolove/veyra` then a real `dsh --profile web` boot registers the plugin, the `/veyra` command, 5 skills, and all 17 tools.

### Limitations (unchanged or newly explicit)

- **No claim of measured engineering-efficiency gain.** The controlled study in `docs/research/m00190-repeated-investigation-benefit.md` (n=10 pairs, 20/20 arms correct) found no significant reduction in repeated investigation: repeat-reads 6.30 vs 6.80, p=0.7266, with memory costing roughly 1.9× the tokens. Automatic learning and recall are verified to work; they are not verified to make an agent faster.
- Markers outside the Markdown shape (`a) `, `• `) are not normalised by the learning gate.
- `run_code` mutation detection is a text heuristic, not an AST analysis; writes performed inside `bash` (`sed -i`, `>`, `git apply`) are not counted as modification evidence. Veyra prefers to miss a change over inventing one.

## [0.1.75] - 2026-11-09

### Changed

- **Settings UI removed:** Veyra no longer registers a dedicated DSH Settings section or client Settings form. It operates automatically with built-in defaults: `recallLimit` defaults to `5` (`0` remains an advanced YAML/programmatic override that disables automatic recalled-memory context only; manual recall, `/veyra`, Observatory, and stored memory are unaffected), `includeReusable` defaults to `true`, and project-specific memory isolation remains unchanged. `observe` and `learn` remain enabled by default. Advanced YAML/Cordis config still uses Veyra `Config` exports.
- **Client bundle:** `./client` remains the Network Graph browser entry point (sidebar/footer action and right-pane tab) and no longer depends on `configForms` or Settings registration.

## [0.1.74] - 2026-11-09

### Changed (contract- and test-verified; no claim of measured real-world autonomous Coding Agent improvement)

- **Evidence-aware recall:** `veyra_recall` tool-floor signal now includes indexed evidence text (`note`/`path`/`uri`/`anchor`), so evidence-only FTS matches are not dropped when title/body/tags lack query tokens. Semantic floor, negative-coverage handling, and stopword safety are preserved; no retrieval redesign.
- **Learning outcome semantics:** test-outcome handling preserves historical failure evidence and does not infer success from incomplete or failed execution. A later pass may represent final verification only when ordered evidence supports failure → identifiable corrective action → pass; otherwise failure remains a failed attempt. Ambiguous cases remain conservative.
- **Reusable memory applicability:** cross-platform reusable knowledge is no longer auto-stamped with capture `os` in a way that can mark it OS-incompatible without explicit applicability evidence. Project-local OS stamping and explicit `context.os` constraints remain honored.
- **Lifecycle & supersession integrity:** explicit `supersede()` preserves the single retired→replacement edge invariant (rejects different-target re-supersession of an already-superseded record) and rejects unusable replacement targets (forgotten, non-current, invalid, stale) without partial mutation. Missing/cross-store behavior, same-target idempotency, and canonical-target authority semantics are preserved.
- **Promotion & authority integrity:** promotion rejects unsafe/non-current/invalid/stale/forgotten paths as applicable and does not manufacture evidence or verification. Canonical promotion preserves existing validation state (it does not manufacture `REVIEWED` from `UNVERIFIED`); unresolved contradictions remain visible; authority/validation/lifecycle-history semantics are preserved.
- **Contradiction visibility:** recall surfaces contradiction visibility for eligible recalled records when a CONTRADICTS partner is not recall-eligible (stale/invalid/forgotten/non-current), without recalling the ineligible partner as normal memory and without silently resolving conflicts.
- **Workspace evidence safety:** workspace containment for evidence-anchor path checks is restored using the existing safe repo-path resolution contract; out-of-workspace absolute paths do not become `{ path }` evidence anchors.

## [0.1.73] - 2026-11-08

### Changed

- **Proactive engineering memory guidance (agent-facing):** aligned Veyra system guidance, `veyra_recall`/`veyra_remember` tool descriptions, and the bundled `veyra` skill around an explicit loop — proactive targeted recall at the start of new non-trivial engineering work (with injected recall snapshots treated as supplementary context, not a replacement), normal work continuing without blocking when no applicable memory is found, and opportunistic learning guidance to consider recording only verified, durable, reusable, evidence-backed outcomes. This improves agent-facing guidance/instructions; it does **not** claim real-world autonomous agent behavior, retrieval success, context delivery/use, or engineering improvement has been measured.
- **Safety boundaries preserved:** repository evidence remains authoritative; recalled memory is supporting context, not truth; session continuity/current turn progress remains out of scope for recall; Veyra does not store secrets, temporary state, unsupported assumptions, or transient conversation noise; derived memory is never automatically promoted to canonical (canonical authority remains an explicit `veyra_promote` action); evidence, trust, provenance, contradiction, stale-record, and project-isolation boundaries remain intact.
- **Bundled skill contract repair:** restored `skills/veyra/SKILL.md` frontmatter/required contract phrases to match the bundled skill definition expected by tests while preserving the aligned workflow.

## [0.1.72] - 2026-11-07

### Added

- **P1 Stage A: Generation Evidence** (`veyra_apply_generation_v1`, local metadata-only): records bounded recall-generation completion evidence for statuses `generated`, `generated_empty`, and `generation_error` (one completion event per provider invocation; invocation-local deduplication prevents duplicate `generation_error` on the same invocation path). Evidence is bounded/corruption-tolerant and excludes raw queries, rendered prompt content, secrets, and unsafe hashes by default; `queryClass` and `errorClass` are bounded metadata. `delivery.status` and `used.status` remain `NOT_VERIFIED` (`source: stage-a-local`) — **no Delivered/Used evidence is verified in Stage A**. Optional explicit outcome linkage (`veyra_apply_outcome_link_v1`) is recorded only when a caller supplies a valid, retained `generationEventId`; linkage is explicit/non-inferential and does not assert actual usage or causality.
- **P3: Write-Gate Trace** (`write_gate_trace_v1`, additive): records bounded, metadata-only trace entries for `ACCEPT`/`MERGE`/`DROP`/`DEFER` write-gate decisions. MERGE traces capture actual before/after scalars (including `authorityBefore`/`authorityAfter`) from the affected record; authority remains unchanged by MERGE. Trace storage is ring-bounded/size-capped, corruption-tolerant, and isolated from aggregate `write_gate_ledger` decisions (trace failures do not change learning verdicts or prevent the aggregate ledger attempt). `veyra_health` reporting is additive/read-only and includes P1 generation/trace summaries.

### Tests / verification (local, verified 2026-11-07)

- New regression coverage: `test/apply-generation-evidence.test.mjs` (P1 generation states, bounds/privacy, project isolation, explicit linkage, NOT_VERIFIED reporting, dedup/frozen-Error regressions) and `test/write-gate-trace.test.mjs` (P3 trace verdicts/MERGE scalars, bounds/isolation/corruption recovery, trace-failure isolation, additive health).
- Integration run (read-only evaluation tracking): `cd /home/lovedolove/projects/Veyra && VEYRA_EVAL_WRITE_TRACKED=0 node --test test/*.test.mjs` → **932 tests, 932 pass, 0 fail, 0 skipped, 0 cancelled** (commit `bdeaa068c24385990dc1648eb827a3f4c3606f05`, `feat: add learning trace and generation evidence`, 2026-11-07T19:18:43+08:00, local `main`; not pushed/no CI for that SHA at review time).

### Compatibility / limitations

- Additive, metadata-only observability; no DSH Web/Profile/runtime changes. Existing write-gate decisions, recall/context rendering behavior, and explicit `veyra_feedback` semantics are preserved. P1 Stage B (Host/API delivery/usage evidence) is gated/deferred; Stage A delivery/used remain `NOT_VERIFIED`.

## [0.1.71] - 2026-11-05

### Added
- Added `veyra_stale_ledger`, a read-only runtime diagnostic tool for enumerating stale Veyra memory records (`validation=stale`). It uses the same project/reusable store resolution and merge semantics as `veyra_health` (project-first, first-seen deduplication), supports bounded pagination (`offset`, `limit`) with total/returned/completion indicators, returns complete record fields for auditing, and includes evidence-anchor/freshness/path-resolution diagnostics where available. Diagnostic fields that cannot be resolved are reported explicitly as unavailable/unresolved (no inference). The tool is strictly read-only and does not perform lifecycle, maintenance, promotion, revalidation, cleanup, or persistence writes.

### Fixed
- Updated `test/m4-applicability-temporal.test.mjs` tool-surface assertion (16→17) for the intentional `veyra_stale_ledger` addition.
- Fixed DSH 0.2.2-rc.1 test compatibility: `test/dsh-runtime.test.mjs` and `test/recall-limit-regression.test.mjs` now load `@deepseek-ai/dsh-tool-executor-native` so `systemPrompt.assemble` has a selected tool executor. `src/plugin.mjs` prompt registration now normalizes Cordis effect disposer returns for DSH 0.2.2-rc.1; `test/settings.test.mjs` mocks/assertions updated for DSH 0.2.2-rc.1 Cordis effect/default-config behavior while preserving settings registration and `includeReusable` default coverage.

### Notes
- `veyra_stale_ledger` is intended to safely expose the stale dataset needed for evidence audits in the same runtime context as `veyra_health`. Loading the updated tool into an already-running authoritative DSH runtime requires an explicit runtime reload/update path; direct authoritative SQLite file access remains intentionally avoided.
- This patch does not claim that an authoritative runtime enumeration of all stale records has been completed.
- Historical release evidence (verified 2026-11-07): npm published `@lovedolove/veyra@0.1.71` at `2026-11-05T17:24:50.655Z`; Git tag `v0.1.71` points to commit `d08ea67f4380cb27072312227a317bc0e93035c7` (tagged 2026-11-06T01:22:28+08:00); GitHub Release `v0.1.71` was published `2026-11-05T17:23:09Z` (release body summarized PR #4 “fix: DSH 0.2.2-rc.1 compat for v0.1.71 tests/runtime fixtures”).

## [0.1.70] - 2026-11-05

### Fixed

- **Retrieval ranking, eligibility, integrity, and polarity**: stabilized eligible memory ranking and preserved retrieval integrity, corrected trailing-without-polarity classification, and filtered zero-signal tool recall results so non-empty `veyra_recall` queries with no lexical/semantic relevance may return `count: 0, items: []` instead of unrelated matches.

### Added

- **`veyra_change_impact` explicit rename evidence (Phase 1, additive)**: optional `renames: [{ from, to }]` maps a changed rename target to its original anchored path for unambiguous impact/trust classification. Paths are normalized via repository-safe resolution; malformed, conflicting, traversal, and out-of-repo rename evidence fails closed. Original stored evidence, authority, and validation are unchanged, and freshness remains conservative (a missing original path is not proof that a moved path is valid).

### Compatibility / limitations

- `veyra_change_impact` gains an optional `renames` field (schema-compatible, additive). `veyra_recall` behavior is corrected for non-empty zero-signal queries and may return fewer results.
- D3.2 Phase 1 is explicit rename evidence only: no automatic git rename detection, no dependency/schema migrations, and no retrieval ranking changes. Rename mappings must be unambiguous.

## [0.1.69] - 2026-11-04

### Fixed

- **Recall budget no longer cuts through a record**: the injected context is now allocated per RECORD BLOCK instead of by truncating the joined text. `joinWithBudget` in `src/context.mjs` previously sliced the rendered string at the character budget and backed up to the last newline, so a record could be cut in the middle: the header survived while its trust line, evidence and contradiction banner fell past the cut, leaving an unattributed claim in the prompt — the exact failure the trust markers exist to prevent. Allocation now treats each record (banners, header, trust, evidence, causal detail, body) as one unit that is emitted whole or dropped whole, retries the kept prefix without detail (body and causal facets) before it gives up a record, keeps the framing while it fits and the heading always, and states the cut with the unchanged notice. Measured on a 50-record extreme recall: at every budget from 500 to 2000 the number of headers equals the number of trust lines (previously budget 1200 emitted 3 headers with only 2 trust lines). Behaviour is unchanged when everything fits — same string, no notice.

- **One oversized record no longer empties recall**: `joinWithBudget` in `src/context.mjs` walked the ranked record blocks and STOPPED at the first block that did not fit the character budget. A single verbose record at the head of the ranking therefore consumed the entire allowance and every smaller record behind it was silently lost — the agent saw framing plus the truncation notice and could not distinguish "nothing matched" from "rank 1 was long". The allocator now skips a block that does not fit and keeps considering shorter later blocks, adapted from `fitWithinBudget` in dsh-engram `src/retrieve/budget.ts` (`if (used + size > totalBudget) { dropped += 1; continue }`). Selection stays greedy in rank order, so a skipped block never displaces a higher-ranked kept one. Measured on a fixture of one ~2.4k-char causal record followed by eight ~190-char records: budgets 400–2500 previously kept ZERO records; now budget 800 keeps 2, 1200 keeps 5, 1600 keeps 7, and 2000 keeps all 8, with headers still equal to trust lines at every budget. When everything fits, behaviour is unchanged.
- **Recall detail is expendable, records are not**: a record block now has two tiers — attribution (header, trust line, evidence, banners) and detail (the body line and the four causal facets). Only detail is dropped when the budget is tight, and it is dropped before any record loses its place. Previously the causal facets had no length cap and the body-retry tier never applied to them, so a record with long causal detail had no expendable part at all: measured on a fixture, a record with 1500-char facets rendered a 6.2k-char block and was dropped whole even at the default 6000-char budget, while its attribution is ~170 chars. Now that record keeps its header, trust line and evidence, and `veyra_recall` recovers the detail. The trimmed pass decides WHICH records survive; leftover room then restores detail in rank order, so a comfortable recall shows full records instead of attribution-only stubs (measured: 1 oversized + 8 small records at the default budget now use 5877 of 6000 chars with full detail on the top record, instead of 2201 chars with no detail at all). A record whose attribution alone cannot fit is still dropped whole — never half a block.

- **Card-context detection no longer fires on ordinary substrings**: `CARD_CONTEXT` in `src/redact.mjs` matched payment terms anywhere in the string, so `discard 4111111111111111`, `unpaid balance …`, `cardboard …`, `discharge …`, `accredit …` and `wildcard …` all redacted a Luhn-valid number that merely sat next to one of those words. Every context term is now word-bounded (`\b`); the multi-word form `american express`, the bare `pan` and the special forms `cc_num` / `cc number` are kept; the ordinary engineering verbs `discover` and `charging` are deliberately left out of the list (a Discover card is still caught through `card` / `credit` or through the grouping/IIN rule). Measured: the 9 false-positive strings now pass through byte-identical, and 9 legitimate positives — including `American Express`, `PAN`, `cc_num` and a grouped `4111 1111 1111 1111` without any context word — are still redacted. `test/redact-pii.test.mjs` gains two regression tests (whole-word negatives, whole-word positives). Other PII patterns were audited for the same class of boundary issue: `secret_key_assignment` requires `:` / `=` immediately after the keyword and `env_assignment` is uppercase-only, so neither has a live substring-boundary defect; the keyword-substring behaviour on uppercase env names is intentional fail-closed over-redaction and is left unchanged.

### Added

- **Checksum- or structure-validated PII is redacted before it reaches memory**: `src/redact.mjs` only ever caught credentials of known SHAPE (bearer tokens, prefixed keys, PEM blocks, quoted secret and env assignments). Anything identifiable only by a checksum or a structural rule passed through unchanged and was persisted verbatim — measured before this change, a Luhn-valid payment card, a valid ISO-13616 IBAN and a structurally valid US SSN all returned `clean: true` from `scrub()`. A second, per-match-validated tier now catches them (Luhn mod-10, IBAN mod-97 with letter expansion, SSN area/group/serial rules), adapted from mnemon `internal/safety/mask.go` (Apache-2.0, "patterns, checksums, no model"). Placeholders are fixed — `[REDACTED_CARD]`, `[REDACTED_IBAN]`, `[REDACTED_SSN]` — because mnemon's "ending in NNNN" style would echo real digits into persisted memory. Its email/phone/account/passport/license kinds were rejected: measured against this repository, an email rule alone would rewrite the ordinary engineering string `git@github.com`, and those kinds carry no checksum or reliable structural rule. Precision is treated as part of the contract: a bare 13-19 digit run is a card only when it carries card grouping **and** a plausible IIN (2-6), or when payment wording sits beside it, so a Luhn-passing snowflake id or the grouped table row `1000 2000 3000 4000` is left byte-identical. Verified by `test/redact-pii.test.mjs` (9 tests): 8/8 validated identifiers caught, 12/12 ordinary engineering strings untouched, and the tier fired in exactly one of 155 scanned repository files — its own test fixture. Values that fail their check are never rewritten, and redaction stays idempotent.
- **Every learning decision is now accounted for**: `writeGate` (`src/learn.mjs`) already returned a four-state verdict — ACCEPT / MERGE / DROP / DEFER with a reason — but `maybeLearn` reduced it to `writeGate(...).record ?? null`, so the automatic per-turn learner and feedback-driven learning kept the written record and threw the verdict away. Only ACCEPT left a trace (as `source.writeGate` on the record); MERGE, DROP and DEFER left nothing, and no surface could answer "why was this turn not learned?". The gate now records its verdict itself, so every caller — per-turn learning, feedback, explicit candidate review — is tallied exactly once. The tally rides the store's existing `meta` key/value table through new `getMeta`/`setMeta` methods on `MemoryStore`, so there is no schema migration, no new table and no new column; it stores only the decision and reason strings (never title, body, evidence or source), so it cannot become a second memory store or a new unredacted write path, and it is never a memory row — `list()` and `count()` do not see it. Accounting is bounded (24 reason buckets plus an `other` overflow, 8 most recent verdicts) and best-effort: a failing `meta` write is swallowed and learning proceeds unchanged. `/veyra health` and `veyra_health` report it as `writeGate` accounting — decisions, top reasons, and the reminder that DROP and DEFER leave no record by design — deliberately kept out of `findings`/`totalFindings`, because a deferred candidate is not a memory-quality problem. Idea taken from dsh-engram `src/write-disposition.ts` (every disposition is observable, a deferral is persisted rather than silently dropped) and the dropped/truncated accounting line in tencentdb-agent-memory `MemoryCore/src/core/hooks/auto-recall.ts`. `test/write-gate-ledger.test.mjs` (10 tests) covers the tally, the no-content property, restart persistence, ledger failure not breaking learning, bounding, the read-only health surface, `maybeLearn`'s unchanged contract, and a ... (line truncated to 2000 chars)

## [0.1.68] - 2026-11-03

### Fixed

- **False contradiction edges (Issue #3)**: replacement-language classification no longer manufactures `contradicts` relations. `classify()` in `src/diff.mjs` previously returned `DIFF.CONFLICT` whenever either claim contained a replacement phrase (`rather than`, `instead of`, `deprecated`, `switched from`, …) with no similarity floor, so one ordinary phrase turned a note into a conflict magnet against peers sharing ~2% of tokens, poisoning both records' trust and surviving `promote` to canonical. The replacement branch now requires a shared-subject anchor (`sharesSubject()` provenance overlap, the same predicate the supersede gate already used) **and** the existing `MIN_CONFLICT_SIM` lexical threshold before it may report a conflict. Same-subject replacements below the floor become `UPDATE`, preserving directional `supersedes` behaviour; zero-overlap matches stay `ADD`. Near-verbatim and polarity branches are unchanged, so genuine conflicts are still detected.

### Added

- **Transactional relation detach**: `/veyra unlink <id> contradicts <targetId> [why]` (`src/relationships.mjs`) removes exactly one `contradicts` edge in both directions inside `BEGIN IMMEDIATE`, using the prior `relations` value as an exact SQL precondition so a concurrent change aborts the whole operation with `nothing was changed`. Only the named edge is removed; every other relation and every field — authority, validation, source, evidence, timestamps — is preserved, and trust reclassifies once the edge is gone. Refuses missing records, cross-store pairs, self-links, absent edges, malformed relations, and any non-`contradicts` type. Previously the only way to detach a false edge was direct SQLite surgery.
- **Read-only contradiction audit**: `/veyra audit contradictions` (`src/audit.mjs`) reports existing `contradicts` edges carrying the defect's signature — claim similarity below the conflict floor, no shared-subject anchor, replacement wording without a subject, or a dangling target — with both endpoints, edge direction, similarity, subject status, per-edge reasons, and the exact `unlink` command to run. Strictly read-only: nothing is unlinked, rewritten, invalidated, or demoted. Bounded to 200 records per store and 50 rendered findings, and it states the provenance limitation (Veyra records no relation provenance, so a flagged edge may be genuine).

## [0.1.67] - 2026-11-03

### Changed

- **Codebase Memory bridge**: upgraded `@lovedolove/dsh-codebase-memory-mcp` from `^0.1.5` to `^0.1.6`. The 0.1.6 release refreshes the CBM README, CHANGELOG, and bundled skill to document the lazily started daemon lifecycle; its runtime source and public exports are unchanged, so Veyra's CBM integration needs no code changes.

## [0.1.66] - 2026-11-03

### Fixed

- **DSH plugin packaging**: removed `bundledDependencies` and rely on declared registry `dependencies` (`@lovedolove/dsh-codebase-memory-mcp: ^0.1.5`). DSH uses `pnpm` to install profile plugins, which does not materialize `bundledDependencies` for git or remote specifications and causes `ERR_MODULE_NOT_FOUND Cannot find module '@lovedolove/dsh-codebase-memory-mcp'`. Declared registry `dependencies` is the DSH-supported mechanism for bundled components.

### Added

- **Runtime dependency check**: added `scripts/runtime-deps-check.mjs` guardrail to `.github/workflows/ci.yml` and `.github/workflows/publish-npm.yml` to verify that all bare runtime imports across shipped files are declared in `dependencies`.
- **Packaging regression test**: added `test/runtime-deps-check.test.mjs` verifying comment stripping, string spans, bare specifier extraction, host-provided dependency handling, and asserting that `package.json` contains no `bundledDependencies` and declares `@lovedolove/dsh-codebase-memory-mcp`.

## [0.1.65] - 2026-11-03

### Added

- **Codebase Memory bundling**: bundle `@lovedolove/dsh-codebase-memory-mcp` as a `bundledDependency`, automatically providing all 6 CBM tools (`cbm_projects`, `cbm_search`, `cbm_snippet`, `cbm_trace`, `cbm_arch`, `cbm_search_code`) upon Veyra installation without requiring a separate plugin.

### Changed

- **CBM extraction and deduplication**: separated CBM ownership into `@lovedolove/dsh-codebase-memory-mcp`, removed duplicate internal CBM modules (`src/code/{client,discovery,engine,types,watcher}.mjs`) from Veyra, and re-routed internal imports to the bundled package.
- **CI and publish workflows**: added `npm install` before tests and packaging in `.github/workflows/ci.yml` and `.github/workflows/publish-npm.yml` to ensure reproducible test runs and verified bundled package artifacts on clean checkouts.

## [0.1.63] - 2026-10-31

### Fixed

- **Web UI**: read the host-provided `webServer` service via `ctx.get`, so a sibling-provided service is found — the direct lookup no longer misses services injected by sibling plugins (PR #2, @Wish985-cell).

### Changed

- **Release pipeline**: explicitly set `draft: false` on the GitHub Release step, so every release is published and never left as a draft.

## [0.1.62] - 2026-10-31

### Fixed

- **Continuous learning**: evidence-gated auto-learning from normal coding-agent turns. User task context + assistant fix + code edit + test-passed output now produces derived, recallable memory (M9 provenance gate and test-outcome regex fix).

### Added

- **Regression tests**: M9 provenance gate user-context-only path; '0 failed' / '0 failures' test-outcome edge case.

# Changelog

## [0.1.61] - 2026-10-30

Fix engineering memory recall after DSH Compaction.

### Fixed

- **Compaction continuity**: restore task intent from compact checkpoints and handle continuation prompts, preserving session and project isolation.
- **Query resolution**: accept `compact-checkpoint` messages, extract intent from `Primary Request and Intent` and `Key Technical Concepts`, and fall back to session-scoped task intent cache.

### Added

- **Regression tests**: `test/compaction-continuity.test.mjs` covering intent extraction, trivial prompt filtering, message walkback, session/project isolation, and end-to-end recall after compaction.

All notable changes to `@lovedolove/veyra` are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [Semantic Versioning](https://semver.org/) on a pre-1.0 `0.1.x` line.

> **Note on version ranges.** Releases are published by pushing a version tag (e.g., `v0.1.60`).
> The tag version must match `package.json` and must not already exist on npm.
> Each published version gets a matching GitHub Release (`vX.Y.Z`) created by the publish
> workflow.

## [0.1.51] - 2026-10-08

Change intelligence phases 1–4 — trust-classified, change-aware recall —
plus store-cache isolation hardening.

### Added

- Read-time **trust classification** (`src/trust.mjs`): every record projects
  `trusted / review_required / stale / contradicted / insufficient_evidence`
  with reasons and a suggested action. A pure read-time projection — it never
  writes and never changes a record's authority or validation; candidates can
  never project as `trusted`; precedence is
  `contradicted > stale > insufficient_evidence > review_required > trusted`.
- **`veyra_change_impact` tool**: maps an explicit `changedFiles` list to
  affected memories, affected evidence anchors, optional review candidates, and
  per-category summary counts. Without the code-intelligence binary it degrades
  to direct file-path matching (`degraded: true`) and never fabricates symbol
  or call-graph evidence.
- **Change-aware ambient context** (`src/context.mjs`): a repository change
  summary leads the recall block and every recalled record renders its trust
  category and action; with no change signal the assembled context stays
  byte-identical, repeated changes don't accumulate, and the projection fails
  closed across workspaces.
- Phase 4 validation harness (`test/phase4-validate.mjs`): standalone, run
  explicitly (not part of `npm test`) — real DSH host services, real repository
  edits restored byte-exactly, and store snapshots proving canonical memory is
  never mutated by the change pipeline.

### Fixed

- `src/store.mjs` cache keys now include the resolved database path
  (`project:${projectDbPath(veyraHome, projectId)}` and
  `reusable:${reusableDbPath(veyraHome)}`) instead of the bare project id and
  the `'reusable'` literal, so the same project id opened under two different
  Veyra homes can never share a cached store.

Full suite: 755 tests passing.

## [0.1.48] – 0.1.50 - 2026-10-07

Tool-output validation, skill-routing boundaries, and memory-title shape.

### Fixed

- Records without `source.context` omit the `context` key instead of emitting
  `null`, which DSH's tool-output validator rejects for object-typed fields.
- Skill routing tightened: bundled skill frontmatter trigger words re-synced
  with `skills/`, the "when health findings accumulate" trigger removed from
  `memory-maintenance` (maintenance now gates on explicit user intent — health
  findings are never authorization), and the `memory-review` workflow order
  corrected.
- Activity-shaped memory titles eliminated: `deriveTitle` drops the
  `Fix: work on X` / `Worked on X` / `Used X` fallbacks, a first-line title must
  pass a claim gate (minimum length plus claim keywords), and only genuine
  causal claims get claim-bearing titles — anything else becomes a neutral
  "Engineering observation". Covered by 23 regression tests.

## [0.1.45] – 0.1.47 - 2026-10-06

False-positive fixes, plus the memory-maintenance skill.

### Added

- Bundled **`memory-maintenance`** skill: applies lifecycle actions (keep /
  supersede / invalidate / forget / tombstone / revalidate / defer) over the
  memory-health findings with before/after reporting.
- Memory-maintenance safety limits enforced by the skill definition itself,
  with a dedicated test suite.

### Fixed

- False positives in change diffing, evidence health, and contradiction
  detection (`src/diff.mjs`, `src/evolve.mjs`, `src/health.mjs`), covered by a
  dedicated regression suite.

## [0.1.42] – 0.1.44 - 2026-10-05

The GOAL-driven memory-lifecycle phases 0–11, and eager Code Intelligence
startup.

### Added

- Memory-lifecycle phases 0–11: write gate, negative (known-failed) knowledge,
  retrieval fusion, applicability and temporal validity, causal provenance, and
  the `veyra_feedback` application loop with recurrence detection (phases 0–6);
  `veyra_health` memory-health findings and `/veyra health` (phase 7, §21);
  forgetting with `protect` / `unprotect` (phase 8, §22/§23); safety and
  reliability hardening — corruption detection, injection warnings, secret
  scrubbing, fail-closed repair (phase 9, §24/§25); goal-directed retrieval
  via `veyra_recall`'s
  `goal` argument (phase 10); and the §30 retrieval benchmark (phase 11).
- `GOAL.md` rewritten as the dsh-memory capability-integration plan that drove
  these phases (not published in the npm tarball).

### Changed

- Code Intelligence starts eagerly: the plugin launches the
  `codebase-memory-mcp` daemon when it loads instead of on the first `cbm_*`
  call, removing first-use latency; the binary stays optional and every code
  tool still degrades gracefully without it.

## [0.1.40] – 0.1.41 - 2026-10-02

### Fixed

- Code-intelligence tool results render correctly in the tool output.
- `veyra_code_status` omits `message` instead of returning `undefined`.

## [0.1.38] – 0.1.39 - 2026-10-01

Dual-Brain — Code Intelligence via `codebase-memory-mcp` — and
lifecycle-scoped DSH service registrations.

### Added

- **Dual-Brain architecture**: `src/code/` adds a stdio JSON-RPC client,
  path-confined discovery of the external `codebase-memory-mcp` binary
  (`CBM_EXE` / `CODEBASE_MEMORY_EXE` / `PATH`) with secret redaction, evidence
  anchor freshness, dual-brain hybrid retrieval, and a debounced filesystem
  watcher; seven Code Intelligence tools (six `cbm_*` plus
  `veyra_code_status`); `/veyra code [status | index | trace | impact]`; the
  bundled `codebase-memory` skill; `THIRD_PARTY.md`. No binaries ship with the
  package — when the binary is absent every code tool returns a structured,
  actionable error and Veyra Memory keeps working.

### Changed

- DSH service registrations and event listeners are bound to the Cordis scope
  effect, so plugin teardown releases them cleanly.
- npm publishing switched to Trusted Publishing (OIDC) — CI no longer holds a
  long-lived npm token.

## [0.1.37] - 2026-09-29

Veyra Agent Policy — the system-prompt guidance becomes a complete agent
policy present at every DSH model step, plus DSH 0.2.0-rc.2 compatibility
metadata.

### Changed

- `src/context.mjs` `GUIDANCE_TEXT`: rewritten as the Veyra Agent Policy —
  availability (five tools, injected recall snapshot), retrieval triggers
  (`veyra_recall` / `veyra_inspect`), explicit non-retrieval rules (trivial
  tasks, never every turn, skip the tool call when the injected snapshot
  already answers), recording triggers (`veyra_remember`) with the rule that
  transient conversation noise must never become memory, validation triggers
  for conflicting or obsolete knowledge, and interpretation rules (results are
  evidence and context, not repository truth; verify important conclusions
  against current code, tests, and git history; similarity never raises a
  record's standing; no silent merge/overwrite/retire — contradictions stay
  visible and the repository wins). All prior invariants are preserved
  (`Observe ≠ Store`, `Candidate ≠ Truth`, `Similarity ≠ Authority`,
  `Memory ≠ Knowledge`, canonical only via explicit `veyra_promote`,
  fail-closed project isolation).
- The policy stays the single static `veyra:guidance` section (order 3050)
  re-assembled by DSH `preStep` before every model step — no second injection
  channel, no per-step dynamic evaluation.

### Added

- `package.json`: `0.2.0-rc.2` declared `compatible` in
  `dsh.compatibility.dshReleases`.
- Tests: policy-coverage and single-static-section assertions
  (`test/plugin.test.mjs`), assembled-policy plus no-duplicate-on-reassembly
  assertions against the real DSH services (`test/dsh-runtime.test.mjs`), and
  `0.2.0-rc.2` admitted to the range and release-matrix checks
  (`test/compatibility.test.mjs`).

## [0.1.36] - 2026-09-29

M12 — evidence intelligence, distillation quality gating, and read-only
consolidation proposals.

### Added

- `src/evidence.mjs`: pure five-state evidence/claim relation classifier
  (`supports`, `contradicts`, `unrelated`, `insufficient`, `ambiguous`) with
  subject-compatibility checks; only structured signals count — prose never
  counts as a test outcome.
- `src/consolidate.mjs`: read-only consolidation detection over bounded store
  lists, producing non-authoritative proposals (duplicate, contradiction,
  outdated, replacement, retirement) — never merges, deletes, or rewrites
  records.
- `/veyra observatory consolidation` (aliases: `consolidate`, `proposals`):
  read-only proposal surface rendering type, why, affected records, evidence,
  and a review-only action per store while preserving project/reusable
  isolation. The maintenance log now reports proposal counts.

### Changed

- `src/understand.mjs`: distillation quality gate drops malformed causal facets
  (regex or truncation artifacts) at the capture boundary — structural
  validation only, never rewrites or fabricates; raw evidence and prose stay
  intact.
- `src/evolve.mjs`: absolute evidence paths are checked as given instead of
  being joined onto the workspace root (which misreported existing files as
  missing); `supersedeEligible` exported for reuse.

Adds three M12 suites (63 tests); full suite: 424 passing.

## [0.1.21] - 2026-09-26

Launch-readiness pass: docs, examples and metadata only — no core changes.

### Added

- `CHANGELOG.md`, grouped by the version range each change shipped in.
- `examples/`: the complete `cordis.patch.yml`, plus `make-demo-output.mjs`, which regenerates `command-output.md` (status, Observatory, recall) from the real `/veyra` command handler against a throwaway demo store.

### Changed

- README rewritten for first-time visitors around the positioning line **Veyra — Engineering Intelligence for Coding Agents**: Install (CLI + GUI + boot-line verification), a 7-step Quick Start, Features/Commands/Skills tables re-verified against the code, an Architecture intro with an aligned diagram, Troubleshooting, Examples and a Compatibility table (verified on DSH `0.1.7-rc.2`). Repo-file links are absolute GitHub URLs so they also resolve on npmjs.
- `/veyra` help banner now reports the installed package version via `packageVersion()` instead of a hardcoded `v0.1.14`, and uses the positioning line.
- `package.json`: description aligned with the positioning, extra keywords, `CHANGELOG.md` added to `files`, `engines.node` bounded to `<25.0.0` to match `dsh.compatibility.nodeVersions`, `dshReleases` += live-verified `0.1.7-rc.2`.

### Fixed

- `skills/veyra/SKILL.md`: clones and worktrees do **not** share project memory — `projectIdFor` hashes `gitRoot|remote`, so separate checkouts stay isolated (probe-verified).
- `docs/architecture-graph.md`: wrong checkpoint date, identity row corrected to `sha256(gitRoot|remote)`, stale "no `dsh.client` bundle" statement removed (`client.js` serves Settings and the sidebar entry).
- `publish-npm.yml`: stale "this repository is private" provenance comment.

## [0.1.20] - 2026-09-26

### Added

- Bundled `legacy-onboarding` skill: baseline assessment, progressive investigation depth, evidence-first extraction, and building a Project Memory Baseline for unfamiliar or legacy repositories.

## [0.1.19] - 2026-09-26

### Added

- Sidebar entry for the Network Graph (dsh-context `sidebar.footer.action` pattern), passing the current workspace through to `/veyra?cwd=`.

## [0.1.18] - 2026-09-26

### Added

- Bounded workspace overview as the Network Graph landing view, plus the full interaction states (hover → click → search) over the real record projection.

## [0.1.17] - 2026-09-26

### Added

- Dedicated **Veyra** section in the DSH Settings dialog (`Recall limit`, `Include reusable`); saved changes re-validate on the Host and apply from the next turn without a restart.

## [0.1.14] – 0.1.16 - 2026-09-25

### Added

- Host-native **Network Graph WebUI** at `/veyra` (vanilla SVG served by the DSH web server) over the derived Local Graph, with JSON endpoints `/veyra/graph`, `/veyra/record`, `/veyra/search`.
- Runtime recall settings (`recallLimit`, `includeReusable`) registered with the DSH native Settings service.

### Fixed

- `recallLimit: 0` is kept as an explicit `0` (it previously coerced to the default `5`), so automatic recall context can actually be disabled; retrieval short-circuits at `limit === 0`.

## [0.1.12] – 0.1.13 - 2026-09-24

### Added

- Derived **Local Graph projection** (`src/graph.mjs`): a bounded 1-hop neighborhood over stored relation edges; recall expands recall-eligible neighbors through it.

### Fixed

- `/veyra observatory` subcommands consume DSH's `rawInput`.

## [0.1.9] – 0.1.11 - 2026-09-24

### Fixed

- Tool outputs satisfy DSH's JSON schema validation (no `undefined` fields), `recordView` round-trips losslessly, and `forget` stays inside the record's own store.

## [0.1.8] - 2026-09-24

### Added

- **Hybrid Search**: SQLite FTS5 BM25 plus exact symbol/path boosts, token-level semantic overlap, intent affinity, and relationship cohesion, reported as a transparent multi-dimensional score breakdown.
- **Unified RAG**: `kind: 'knowledge'` project documentation retrieved together with engineering memory.
- **Knowledge Observatory**: `/veyra observatory` read-only dashboard — overview, search signals, record inspection, causality, relationships, contradictions.

## [0.1.7] - 2026-09-24

### Added

- Structured causal extraction and remedy distillation: `symptom → rootCause → remedy → verifiedOutcome` facets on records.

## [0.1.4] – 0.1.6 - 2026-09-24

### Added

- Understand / evolve / intent loop: staleness marking, intent-aware retrieval, and repository knowledge health.

### Fixed

- DSH-native observe/recall so the ambient memory loop actually runs.

## [0.1.0] – 0.1.3 - 2026-09-24

### Added

- Initial release: native Cordis plugin with session observation, candidate → derived learning, the `veyra_*` tools, the `/veyra` command, system-prompt guidance plus per-turn recall context, and the bundled `veyra` skill.
- npm publishing pipeline (publish on every `main` push) and CI on Node 22/24.
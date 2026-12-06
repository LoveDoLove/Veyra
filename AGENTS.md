# AGENTS.md — Veyra Coding Agent Entry Point

Veyra is a **DSH Cordis plugin** (`@lovedolove/veyra`): evidence-backed,
project-isolated engineering memory plus an optional Code Intelligence layer.
The repository is the source of truth; memory is not.

This file holds only **rules** and **routing**. Details live in
[`docs/agent-guides/`](docs/agent-guides/README.md).

---

## 1. Read the guide for your task

| If the task is about… | Read |
| --- | --- |
| Finding a document, or the file that owns a behavior | [docs index](docs/README.md), [codebase map](docs/agent-guides/codebase-map.md) |
| Product direction, priorities, reference research, versions | [Product Evolution Blueprint](docs/PRODUCT-EVOLUTION-BLUEPRINT.md), [Reference Research PRD](docs/REFERENCE-RESEARCH-PRD.md) |
| What Veyra is: scope, layers, data flow, boundaries, memory model | [architecture](docs/agent-guides/architecture.md), [memory model](docs/reference/memory-model.md) |
| The user-facing surface: commands, tools, config, storage | [reference/](docs/reference/) — `commands.md`, `tools.md`, `configuration.md` |
| Vision, design principles, honest claim layers | [whitepaper](docs/WHITEPAPER.md) |
| Design decisions, boundaries, when to add a module/dependency/field | [engineering principles](docs/agent-guides/engineering-principles.md) |
| Authority, trust, isolation, redaction, fail-closed rules | [safety and invariants](docs/agent-guides/safety-and-invariants.md) |
| Planning, landing, testing, regression prevention | [development workflow](docs/agent-guides/development-workflow.md), [testing and verification](docs/agent-guides/testing-and-verification.md) |
| Cordis/DSH lifecycle, tools, commands, settings, WebUI seams | [DSH integration](docs/agent-guides/dsh-integration.md) |
| `cbm_*` tools, Code Intelligence, the bridge package | [CBM integration](docs/agent-guides/cbm-integration.md) |
| `package.json`, CI, npm publishing, releases | [release and packaging](docs/agent-guides/release-and-packaging.md) |

Before proposing a version change, read the Product Evolution Blueprint: it
sets direction but never overrides these guardrails. When a task spans areas,
read architecture and safety before implementation detail.

---

## 2. Non-negotiable guardrails

**Repository truth wins; candidates are not truth.** Memory is recalled
context, never authority: never claim code does something because a memory
says so. Auto-captured observations stay `candidate` and are never
auto-recalled; only `derived` and `canonical` are recall-eligible. `canonical`
requires an explicit user action (`assertAuthorityTransition` refuses
otherwise); never promote authority implicitly.

**Workspace isolation is a hard boundary.** Storage lives under
`$DSH_HOME/veyra/` (or `$VEYRA_HOME`), never in the user's repository. Rooms
are keyed by DSH `WorkspaceId` (`src/rooms.mjs`), never by filesystem path —
two workspaces on one repository are two rooms. There is no path-keyed
fallback: without a usable registry, fail closed with
`workspace-registry-unavailable` (never declared) or
`workspace-registry-not-ready` (declared but broken). Pre-rooms
`projects/<projectId>` and `reusable/` databases are never read, written,
migrated, merged, or deleted.

**Fail closed; secrets are redacted first.** Corrupt records, unknown enums,
and unavailable services degrade or refuse — never silently become
authoritative, and observation or recall failures must never break the agent
loop. Every write path goes through `src/redact.mjs`; never add one that
bypasses it.

**CBM stays a separate package.** Load it only through `src/cbm-bridge.mjs`
(the only file naming the specifier), which degrades to a frozen stub when the
package is absent. Do not copy bridge internals into `src/` or register
`cbm_*` tools — those belong to the Codebase Memory plugin.

**Settings belong to Veyra.** Config is owned by Veyra's `Config`/`client.js`.
Do not work around Veyra problems by editing DSH core, DSH profiles, or
another plugin.

**Change only what the task needs.** No new dependency, module, schema field,
service, scheduler, or daemon without demonstrated need and review. Do not
refactor, reformat, rename, or "clean up" code outside the task, and do not
modify unrelated files. No vision/image-capable workflows.

---

## 3. DSH Web safety (absolute)

- **NEVER kill, stop, restart, or start a second DSH Web.**
- **NEVER change the DSH Web port.**
- If a restart is required, **STOP and tell the user.**

Tests must never bind the live DSH Web port or touch a live DSH home; use
isolated temp homes and in-process composition
([testing and verification](docs/agent-guides/testing-and-verification.md)).

---

## 4. Working rules

- Understand the existing architecture before changing code; prefer the
  smallest correct change that fully solves the task. Local reference
  checkouts under `/home/lovedolove/projects/refs` are context, not truth.
- Match existing module boundaries, naming, and comment style; file headers
  document *why* — keep that convention.
- Change behavior only with a test that would have caught the old behavior.
- Verify with tests and real runtime behavior; never claim success without
  evidence.
- Before writing a new function or rule, search the repo for an existing one
  (CodeGraph when indexed).
- Commit only what the task asked for; do not push or release unless
  instructed.

---

## 5. Before reporting completion

```text
Relevant guide(s) read
Tests run and passing (exact counts)
Git diff reviewed — only intended files changed
Runtime behavior verified when applicable
No unrelated changes
No safety invariant weakened
```

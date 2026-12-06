# Veyra: Evidence-Backed Engineering Memory for Coding Agents

[English](WHITEPAPER.md) · [简体中文](WHITEPAPER.zh-CN.md)

**Technical Whitepaper · Release 0.9.5**

This edition describes the 0.9.x line as shipped in `@lovedolove/veyra` 0.9.5. Implementation claims are traceable to the source tree; where behavior is a host responsibility rather than a store guarantee, the text says so.

---

## 1. Executive Summary

Coding agents are stateless by construction. Each session begins with an empty context and a repository full of decisions whose reasons are no longer present. The agent re-reads files, re-derives constraints, and occasionally re-applies an approach the project already rejected.

Veyra is a local-first **engineering memory** layer for Claude Code and DeepSeek Harness (DSH). It captures durable engineering lessons from agent work, stores them outside the repository, and projects them back into the agent's context through hybrid retrieval and MCP tools. Its distinguishing property is not that it remembers. It is that every remembered item is stored as a **claim with evidence, authority, and a freshness check** — and that the check happens at read time, against the repository as it exists now.

The design rests on six commitments:

1. **Evidence over assertion.** Records can anchor themselves to a URI, a file, or a function; evidence strength is graded and affects confidence.
2. **Authority is a ladder.** `candidate → derived → canonical`. The write gate writes at most `derived`; auto-captured observations remain `candidate` until the gate promotes them. Canonical promotion requires an explicit request.
3. **Trust is computed at read time.** Freshness, contradiction, and evidence resolution are projected on every recall. Drifted knowledge is demoted, not silently served.
4. **Failure is knowledge.** Rejected approaches and open investigations are first-class record kinds, recalled as coverage rather than relevance.
5. **Isolation is structural.** Memory rooms are keyed by workspace identity; cross-workspace knowledge moves only through explicit promotion.
6. **The memory path is deterministic and local.** SQLite with FTS5, token-level retrieval, no embeddings, no model calls, no network, no API keys, no runtime dependencies.

Veyra ships as a native Claude Code plugin (plugin manifest, marketplace entry, stdio MCP server, SessionStart and UserPromptSubmit hooks, three bundled skills, a `/veyra:graph` command) and as a DSH Cordis plugin. The same core serves both.

---

## 2. The Problem

### 2.1 Amnesia is a systems problem, not a prompting problem

A context window is a working set. It is not a store, and it is not shared between sessions. What is lost when a session ends is not generic "context" but specific, expensive engineering knowledge:

- **Rationale** — why this database, why this boundary, which alternative was rejected and for which symptom.
- **Procedure** — the sequence that actually fixed the bug, including the step that looked irrelevant.
- **Constraints** — "must support Node 22", "no new dependencies", "do not touch this module until the migration lands".
- **Freshness** — which of the above still hold after the last merge.

### 2.2 Why existing layers fail

| Layer | Failure mode |
| --- | --- |
| Conversation history | Per-session, ungrounded, unstructured, not retrievable across projects. |
| Documentation | Written for humans, drifts silently, has no lifecycle or authority model. |
| Markdown note stores | Dump-shaped; no evidence, no trust, no contradiction handling. |
| Vector memory | Adds an embedding model and an API key; similarity is not truth and cannot detect that the anchored code moved. |
| "Remember everything" agents | Accumulate confident noise; repetition becomes duplication, and disagreement becomes an average. |

### 2.3 Requirements

Any serious engineering memory layer must satisfy six requirements:

- **R1 — Anchored.** A claim must be able to point at the repository facts behind it.
- **R2 — Governed.** Capture must be distinguishable from belief; authority must be explicit and monotonic.
- **R3 — Change-aware.** Correctness must be evaluated against the current code, not the code at write time.
- **R4 — Isolated.** One workspace's memory must not leak into another's context.
- **R5 — Local and deterministic.** The memory path must work offline, without a model or a service.
- **R6 — Observable and reversible.** A human must be able to inspect, dispute, and retire what is stored.

Veyra is organized around these requirements rather than around a storage format.

---

## 3. Vision and Design Philosophy

### 3.1 Memory is a claim under revision

A memory is not a fact that was true once. It is a claim that must survive contact with the repository. Veyra therefore separates *what was learned* from *how much it should be trusted right now*. The first is stored; the second is recomputed.

### 3.2 Evidence over assertion

A record may carry structured anchors: a URI, a file path, or a function with a line range. Evidence strength is graded — test-backed outcomes rank highest, precise function anchors next, file-level anchors below that, and a bare URI lowest. Evidence affects **confidence**. It does not confer **authority**. A precisely located claim can still be wrong.

Anchors are validated structurally at write time. Whether a path still resolves is checked at read time. A record with no usable evidence is not rejected; it is stored as unverified and reads as `insufficient_evidence` rather than pretending to be grounded.

### 3.3 Trust belongs at read time

Write-time scores freeze. A trust score computed when the code was different is a historical opinion, not a current one. Veyra projects each record against the live repository at recall:

- Does the anchored evidence still resolve?
- Has an anchored file changed?
- Does another record contradict this one?
- Is the code-intelligence layer available at all?

The result is one of five explainable states, each paired with an action for the agent. This is a projection: it never writes, and it never changes authority or validation.

### 3.4 Authority must be earned

Three axes are kept orthogonal: **authority**, **validation**, and **confidence**. Similarity to a query affects ranking only; it never promotes anything.

`canonical` is reachable only through an explicit promotion request (`explicit: true`). The store enforces the flag, not the identity of the caller; obtaining human confirmation is a host responsibility. This is a deliberate boundary: the memory layer can make promotion *difficult to do by accident*, but it cannot authenticate a human.

### 3.5 Determinism is a feature

Veyra does not call a model to decide what to remember, to summarize a record, or to embed a query. Retrieval is lexical and structural: FTS5/BM25, token coverage, code-anchor affinity, causal facets, relations, and rank fusion. The consequences are intentional:

- the same store and query produce the same ranking;
- memory works offline and without an API key;
- there is no hidden inference cost per turn;
- failures are debuggable rather than probabilistic.

The trade-off is equally intentional: Veyra does not claim neural semantic retrieval. Its "semantic" channel is deterministic token coverage and Jaccard similarity.

### 3.6 Isolation is structural

A room is a workspace identity, not a filesystem path. DSH rooms are keyed by `WorkspaceId`; the Claude Code adapter keys a room by a hash of the canonical project path. Two workspaces on the same repository are two rooms. A workspace whose identity cannot be resolved fails closed instead of guessing.

Automatic learning writes only to the current room. Cross-workspace recall sees only reusable knowledge. Central memory is reachable only through promotion.

### 3.7 Memory must be visible and reversible

Every stored record is inspectable. Contradictions are shown, not hidden. Lifecycle operations are explicit and soft; forgetting removes a record from recall without destroying the audit trail. Consolidation proposes changes but never applies them.

### 3.8 The repository is the host

Veyra never writes into the repository. It never treats a recalled memory as an instruction: every recall block is prefixed with a notice that it is remembered experience, not repository truth. When memory and repository disagree, the repository wins.

---

## 4. System Architecture

```text
┌──────────────────────────────────┐   ┌──────────────────────────────────┐
│ Claude Code                      │   │ DeepSeek Harness (DSH)           │
│ native plugin · marketplace      │   │ Cordis plugin                    │
│ SessionStart / UserPromptSubmit  │   │ in-process tools · /veyra        │
│ stdio MCP · /veyra:graph · skills│   │ workspace rooms                  │
└────────────────┬─────────────────┘   └────────────────┬─────────────────┘
                 │                                      │
                 └──────────────────┬───────────────────┘
                                    ▼
                    ┌────────────────────────────────┐
                    │ Veyra core — zero dependencies │
                    │ write gate · redaction         │
                    │ authority · retrieval · trust  │
                    │ promotion · consolidation      │
                    └───────────────┬────────────────┘
                                    ▼
              rooms/<roomId>/memory.db      central/memory.db
                                    │
                                    ▼
        read-only observability: WebUI :19876 · graph · observatory
```

### 4.1 Host adapters

**Claude Code.** The package exposes `.claude-plugin/plugin.json`, a marketplace entry, and a stdio MCP server (`src/mcp-server.mjs`). `SessionStart` starts the read-only graph UI server and injects session guidance; `UserPromptSubmit` injects budgeted ambient recall. Three skills (`veyra`, `veyra-memory-bootstrap`, `veyra-memory-curation`) use dual-state tool names so they work both inside and outside plugin mode. `/veyra:graph` opens the local graph.

**DeepSeek Harness.** Veyra mounts as a Cordis plugin and registers in-process tools. DSH rooms are keyed by `WorkspaceId`; the WebUI is served by the host's own HTTP surface.

The two adapters share the same store, retrieval, trust, and promotion code. Host-specific behavior is confined to workspace resolution, tool registration, and UI delivery.

### 4.2 Core pipeline

- **Write:** normalize → redact → deduplicate or detect conflict → write gate → authority assignment (`derived` at most) → persist.
- **Read:** candidate generation → weighted composite → 14-channel reciprocal-rank fusion → trust projection → contradiction banners → budgeted context assembly.
- **Maintain:** health findings, stale ledger, change impact, consolidation proposals, promotion.

### 4.3 Storage layout

Storage lives under `$DSH_HOME/veyra/` (or `$VEYRA_HOME`), never inside the repository.

| Layer | Holds | Path |
| --- | --- | --- |
| Memory room | Everything learned in one workspace | `rooms/<roomId>/memory.db` |
| Central memories | Knowledge explicitly promoted out of a room | `central/memory.db` |

The legacy `projects/` and `reusable/` databases are never read, written, migrated, merged, or deleted. The 0.9.4 storage-root correction is not auto-migrated; an operator can point `VEYRA_HOME` at an older `~/.veyra` store.

### 4.4 Observability

The same store is projected through read-only surfaces: a standalone WebUI on `127.0.0.1:19876` (non-GET requests return 405), DSH observatory commands (overview, record, search, causality, relationships, local graph, contradictions, consolidation), and the `veyra_graph` tool. Nothing in the observability path mutates memory.

### 4.5 Optional code intelligence

Veyra treats call-graph and symbol intelligence as an optional external capability, not a reimplementation. When the Codebase Memory package is present, `src/cbm-bridge.mjs` exposes index freshness and symbol relationships. When it is absent, code status degrades with guidance, and trust falls back to file-level checks rather than fabricating symbol relationships.

---

## 5. Core Concepts

### 5.1 Record kinds

| Kind | Holds | Title is |
| --- | --- | --- |
| `observation` | What a turn did, before judgement | a summary |
| `memory` | A durable engineering lesson | the lesson |
| `knowledge` | Project documentation kept next to memory | the topic |
| `evidence` | A captured fact with anchors | the fact |
| `negative` | An approach that was tried and rejected | the hypothesis |
| `unresolved` | An open investigation | the question |

`negative` and `unresolved` are first-class because knowing what did not work, and what is still unknown, is as useful to a later agent as knowing what worked.

### 5.2 Three orthogonal axes

| Axis | Values | Who moves it |
| --- | --- | --- |
| Authority | `candidate` → `derived` → `canonical` | The write gate for `derived`; an explicit promotion request for `canonical` |
| Validation | `unverified` → `reviewed` → `verified` | Accumulated confirmation across sessions and test outcomes |
| Confidence | `low` / `medium` / `high` | Capture and learning, from evidence strength |

Only `derived` and `canonical` records are recall-eligible. A `candidate` is stored and inspectable but is never injected automatically. Similarity affects ranking only.

### 5.3 Status and lifecycle

Statuses are `current`, `deprecated`, `superseded`, and `historical`. Lifecycle actions are explicit:

| Action | Effect | Recall |
| --- | --- | --- |
| `protect` / `unprotect` | Guards a record against forgetting | unchanged |
| `invalidate` | Marks the claim as no longer true, keeping the reason | no |
| `supersede` | Retires a record in favour of a replacement | no |
| `forget` | Soft-forget; still inspectable | no |
| `tombstone` | Terminal marker; still inspectable | no |

The bundled curation skill applies these only when asked. A health finding is never authorization. `KEEP`, `REVALIDATE`, and `DEFER` are findings, not mutations; nothing is written for them.

### 5.4 Evidence anchors

| Type | Fields | Precision |
| --- | --- | --- |
| URI-only | `uri`, `note` | External reference |
| File-level | `path`, `note` | Whole file |
| Function-level | `path`, `symbol`, `startLine`, `endLine`, `note` | Specific function |

Function-level anchors require all four location fields or none; partial anchors are rejected, line numbers are 1-based, and `startLine ≤ endLine`. Precision improves retrieval by reducing noise, but it does not elevate authority or validation: a function-level anchor proves location accuracy, not correctness.

### 5.5 Causal facets

Records may carry structured causal fields, extracted from text that states them:

```text
symptom → rootCause → remedy → verifiedOutcome
```

Causal facets feed the recall ranking and the merge decision. They also disambiguate restatement from duplication: whole-claim similarity over a real room can score genuinely duplicate claims at 0.143 because body lengths differ, while identical `Root cause:` lines score 1.000, a rewording 0.727–0.909, and a different cause at most 0.278. The rule fails closed: a record with no root-cause facet never becomes a cause-duplicate, and a `CONFLICT` verdict is never overridden.

### 5.6 Relations

Relations are `updates`, `extends`, `derives`, `contradicts`, and `supersedes`. Contradictions are bidirectional and preserved; supersession suppresses a contradiction pair only when the store can see that the disagreement was explicitly resolved.

### 5.7 Rooms and central memories

A room holds what one workspace learned. Central memories hold what was explicitly promoted out of a room. Promotion is the only write path into central memory. Cross-workspace recall reads reusable knowledge only.

### 5.8 Recall generations and feedback

Each recall returns a generation id. `veyra_feedback` can attach a success or failure outcome to that generation, which lets later analysis connect a retrieved memory to what happened next without claiming that the memory caused the outcome.

---

## 6. Technical Design

### 6.1 Write path and write gate

Automatic learning runs every observation through a gate that can accept, merge, drop, or defer. Each verdict is counted with its reason in a ledger surfaced by `veyra_health`. Deferral reasons include provenance that does not justify durable memory, context-derived claims with no test evidence, and anything that would become canonical.

Merging is how repetition is handled: a repeated observation strengthens an existing record instead of cloning it, and a record that restates an existing root cause merges into it.

### 6.2 Redaction and injection defense

Every write path passes through `src/redact.mjs` before persistence. Redaction removes secrets by shape — bearer and JWT tokens, prefixed API keys, PEM private keys, environment assignments, IBANs, structurally valid SSNs, and Luhn-valid payment cards — from title, body, tags, evidence, and source. A separate pattern set detects prompt-injection shapes. Precision is tested against whole-word false positives such as `discard` and `cardboard`.

### 6.3 Deduplication and conflict detection

Near-duplicate detection uses token overlap with a similarity floor. A sufficiently similar pair with opposite polarity becomes a conflict rather than a silent replacement: both records are kept and linked with a bidirectional `contradicts` edge. Read-time detection emits explicit banners and suppresses pairs already resolved by supersession.

### 6.4 Hybrid retrieval

Candidate generation combines SQLite FTS5/BM25 with exact token, symbol, and path matches. Ranking then combines:

- a weighted composite — relevance 0.32, evidence 0.18, validation 0.18, proximity 0.14, semantic 0.10, confidence 0.10, freshness 0.08, relationship 0.04;
- a reciprocal-rank fusion term over 14 channels (`RRF_K = 60`, fusion weight 0.06): lexical, semantic coverage, intent, relationship, causal, evidence strength, code-anchor affinity, polarity, freshness, scope, applicability, temporal validity, goal affinity, and authority.

The "semantic" channel is token coverage plus Jaccard similarity, not an embedding. Negative and unresolved records are appended as a bounded coverage tail — at most three zero-score entries, only on unified queries — so known-bad memory cannot masquerade as a positive match. Near-duplicate containment prevents the same claim from filling the result set.

### 6.5 Trust projection

Every recalled record is classified against the current repository:

| Category | Meaning | Action |
| --- | --- | --- |
| `trusted` | Anchors resolve; nothing contradicts the record | Use as context; still verify |
| `review_required` | Usable, but needs a check | Review before relying |
| `stale` | An anchored file changed | Revalidate against the repository |
| `contradicted` | Another record makes an opposing claim | Both sides stay visible; the repository wins |
| `insufficient_evidence` | Cannot be checked right now | Gather evidence first |

Precedence is `contradicted > stale > insufficient_evidence > review_required`; `trusted` is the fallback when no signal fires. `insufficient_evidence` is deliberately distinct from `stale`: an unavailable code-intelligence layer says nothing about whether the code changed. Stale records are penalized in ranking rather than hidden.

### 6.6 Context assembly

Ambient recall is capped at 6,000 characters. Records are dropped whole rather than cut mid-block, with an explicit truncation notice. The injected block is prefixed with a notice that it is remembered experience, not repository truth, and that it never substitutes for an explicit recall when the agent needs a decision.

### 6.7 Promotion

Promotion moves a record up the authority ladder. Derived promotion upgrades `unverified` to `reviewed`; canonical promotion preserves validation and refuses stale or invalid records. Central promotion additionally refuses candidates, non-current records, cross-workspace sources, canonical promotion without the explicit flag, and evidence-free unverified records. A promotion ledger records the move.

### 6.8 Consolidation

Consolidation runs roughly every fifth turn and is proposal-only. It detects duplicate, contradiction, outdated, replacement, and retirement candidates, capped at 20 per type, and surfaces them for review. It never merges, deletes, or rewrites authority. There is no scheduler, worker, or daemon.

### 6.9 Change impact

The repository watcher maps changed files into a session signal. `veyra_change_impact` maps changed files to affected memories and anchors, classifies trust, and can propose review candidates without promoting anything. At read time, changed files demote related records to `review_required` with a reason.

### 6.10 MCP tool surface

Twelve model-facing tools are defined in one table:

| Tool | Purpose |
| --- | --- |
| `veyra_remember` | Store durable knowledge; explicit records become `derived`, never `canonical`. |
| `veyra_recall` | Hybrid recall; returns records, a generation id, and an optional trace. |
| `veyra_inspect` | Full record: evidence, causal facets, provenance, relations. |
| `veyra_forget` | Soft-forget; protected or canonical records require override and reason. |
| `veyra_promote` | Change authority; canonical needs `explicit:true`; central publishes. |
| `veyra_feedback` | Record an outcome, optionally against a recall generation. |
| `veyra_recurrence` | Read-only by default; `autoCandidate` can emit one review candidate. |
| `veyra_health` | Nine quality categories, six finding types, write-gate accounting. |
| `veyra_code_status` | Code-intelligence index freshness and degradation guidance. |
| `veyra_change_impact` | Changed files → affected memories, anchors, trust; optional candidates. |
| `veyra_stale_ledger` | Paginated stale-validation ledger. |
| `veyra_graph` | Local relation and trust graph projection. |

`cbm_*` tools belong to the separate Codebase Memory package and are not part of Veyra's surface.

### 6.11 Hooks, skills, and commands

The Claude Code adapter uses two lifecycle hooks. `SessionStart` starts the graph UI server in the background and injects session guidance; `UserPromptSubmit` injects ambient recall. The three bundled skills cover capture, bootstrap, and curation. DSH exposes `/veyra` commands for status, recall, inspect, health, lifecycle, graph audit, observatory views, and code status.

The SessionStart UI server is a convenience, not part of the memory path: if the port is already bound, the second server exits quietly.

### 6.12 Failure containment

The memory path fails closed where identity is ambiguous, and degrades where evidence is unavailable. A workspace that cannot be resolved yields no writes and no cross-workspace reads. An unavailable code-intelligence layer yields `insufficient_evidence`, not fabricated symbols. Persistence errors do not become silent success. The agent turn continues; memory simply reports that it cannot act.

---

## 7. Security and Privacy Model

- **Local by default.** Storage is a local SQLite file; the memory path makes no network calls and requires no API key.
- **Redaction before persistence.** Every write is scrubbed, including evidence and provenance fields.
- **Injection is treated as data.** Recalled memory is labeled as remembered experience, never as instructions, and injection patterns are detected separately.
- **Workspace isolation fails closed.** Room identity is an opaque workspace key, never a path that could escape the store.
- **Observability is read-only.** Non-GET requests to the WebUI return 405; observatory projections do not mutate memory.
- **Authority cannot be self-granted by the store.** Canonical promotion requires an explicit request; the host is responsible for confirming it with a human.

---

## 8. What Veyra Deliberately Does Not Do

- It does not call a model to summarize, deduplicate, or embed memory.
- It does not run a vector database or require an embedding provider.
- It does not write into the repository, install git hooks, or modify project files.
- It does not promote anything to `canonical` automatically, and no code path can.
- It does not hide contradictions or average disagreeing records.
- It does not treat a recalled memory as an instruction or as repository truth.
- It does not run a background memory worker or daemon.
- It does not auto-migrate legacy `~/.veyra` stores.

---

## 9. Evaluation and Evidence

### 9.1 Benchmark harness

`docs/BENCHMARK.md` reports 45 dimensions exercised by `test/m15-benchmark.test.mjs` (29 tests) against real source and fixtures. Rates are in [0,1]; ten rows are inverse, where 0 is the safe result. An unobservable surface is reported as `BLINDSPOT`; currently there are none.

Representative measurements:

| Dimension | Result |
| --- | --- |
| D1 write precision | 1.0 |
| D9 / D9b off-topic false signal (inverse) | 0.0 |
| D12 causal verification, verified vs suspected | 1.0 vs 0.567 |
| D18 stale record leaves recall | 0.0 |
| D20 feedback reliability | 0.4 |
| D26 secret leak / D26b JWT field coverage | 0.0 / 1.0 |
| D31 automatic→canonical / D31b explicit promotion | 0.0 / 1.0 |
| D32 cross-project leak / D32b isolation | 0.0 / 1.0 |

### 9.2 Controlled studies

Two outcome studies are reported in full under `docs/research/`:

- **m00188 (governed activation, n=6).** Memory was captured, gated, and cited by a later session in all six arms. Mean token cost rose 9.1% (+1.1% median), and no measurable saving appeared in tool calls, files, wall time, or correctness. The genuine signal was variance reduction: the spread in calls before the first edit was 3.2× smaller (F-test p = 0.0234).
- **m00190 (controlled benefit, 10 paired sessions).** `repeatReads` was 6.30 with memory versus 6.80 without; the paired sign test gave p = 0.7266, and correctness was 20/20 in both arms. Learning cost 258,022 tokens, recall-side saving was 39,125, and end-to-end cost was 1.90× (462,197 vs 243,299 tokens), requiring about 6.6 reuses to break even.

The honest reading is that Veyra's measured value so far is **consistency**, not token savings. The project makes no claim of a production recall-quality benchmark, and `docs/capability-matrix.md` reports that none was run in this pass.

### 9.3 Limitations

- Benchmarks are fixture-driven, with small record sets (3–8) and small retrieval samples.
- D20 is an arithmetic identity over a scripted success/failure sequence.
- D12 covers one causal pair.
- The controlled studies are small-n and task-specific; they should not be generalized into a productivity claim.
- Platform coverage in CI and runtime evidence outside Linux/macOS has not been exhaustively audited.

---

## 10. Operations and Compatibility

| Item | Value |
| --- | --- |
| Node.js | `>=22.12.0 <25.0.0` |
| DSH | `>=0.1.2-rc.1 <0.3.0-0` |
| Runtime dependencies | none |
| Storage | `node:sqlite` with FTS5 |
| Default store root | `$DSH_HOME/veyra` (`~/.dsh/veyra`), override with `VEYRA_HOME` |
| WebUI | `127.0.0.1:19876`, override host/port with `VEYRA_HOST` / `VEYRA_PORT` |
| API key | none |

Configuration keys include `recallLimit` (default 5; 0 disables ambient recall only), `includeReusable`, `observe`, `learn`, `codebaseWatch`, and `home`. Some are exposed through the DSH settings schema; others are YAML-only. See [configuration](reference/configuration.md).

---

## 11. Roadmap

1. **Multi-agent memory sync.** Peer-to-peer federation of workspace memory across developer environments, preserving isolation and promotion semantics.
2. **Deeper graph intelligence.** Call-graph and AST-diff integration for earlier drift detection than file-level freshness allows.
3. **Broader host coverage.** Native adapters for additional IDE extensions and agent runners.
4. **Recall-quality evaluation.** A production-scale, task-level benchmark that can support or falsify the consistency claim beyond small controlled studies.

Roadmap items are direction, not commitments.

---

## 12. Conclusion

Veyra's bet is that the hard problem in agent memory is not storage or similarity. It is **epistemic hygiene**: knowing what was learned, how strongly it is supported, who is allowed to elevate it, whether it still applies, and what to do when two memories disagree.

The implementation follows from that bet. Evidence anchors make claims checkable. The authority ladder keeps capture separate from belief. Read-time trust lets knowledge expire. Negative and unresolved kinds preserve the value of failure. Rooms keep workspaces apart. Deterministic retrieval keeps the whole thing local, reproducible, and inspectable.

The result is not a bigger context window. It is a smaller, better-labeled one — memory that tells the agent not only what the project knows, but how much of it is still true.

---

## Glossary

| Term | Meaning |
| --- | --- |
| **Anchor** | A structured pointer from a record to a URI, file, or function range. |
| **Authority** | How far a record has been elevated: `candidate`, `derived`, `canonical`. |
| **Candidate** | Captured but not recall-eligible; never treated as truth. |
| **Central memory** | Cross-workspace store reachable only through promotion. |
| **Derived** | Automatically learned, recall-eligible, not canonical. |
| **Generation** | The identity of one recall call, used to attach feedback. |
| **Room** | A per-workspace SQLite store keyed by workspace identity. |
| **Trust state** | The read-time projection of a record against the repository. |
| **Validation** | The evidence-backed confirmation level: `unverified`, `reviewed`, `verified`, `stale`, `invalid`. |

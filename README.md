# Veyra

<p align="center"><img src="assets/brand/veyra-logo.svg" alt="Veyra — Evidence-backed engineering memory for coding agents" width="620"></p>

[English](README.md) · [简体中文](README.zh-CN.md)

**Engineering memory for coding agents — with receipts.**

Veyra is a local-first memory layer for **Claude Code** and **DeepSeek Harness (DSH)**. It remembers the decisions, constraints, root causes, and dead ends a project has already paid for — then re-checks that memory against the live repository every time it is recalled.

Most agent memory stores text. Veyra stores a **claim**: structured evidence anchors, an explicit authority level, a validation status, and a trust state recomputed at read time. If the code has moved on, the memory is demoted — not repeated with confidence.

`Local SQLite` · `Zero runtime dependencies` · `No embeddings` · `No API keys` · `No memory daemon` · `Nothing written into your repo`

[![npm](https://img.shields.io/npm/v/@lovedolove/veyra?color=16a34a)](https://www.npmjs.com/package/@lovedolove/veyra)
[![CI](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml/badge.svg)](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml)
[![node](https://img.shields.io/badge/node-%3E%3D22.12%20%3C25-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/package.json)
[![license](https://img.shields.io/badge/license-MIT-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-blueviolet)](https://github.com/LoveDoLove/Veyra)

---

## The problem

A coding agent starts every session brilliant and amnesiac. It re-reads the same files, re-derives the same constraints, and sometimes re-applies a fix the project already rejected.

The usual fixes each fail in a different way:

- **Conversation history** dies with the session and has no link to the code.
- **Docs and notes** drift silently; nothing tells the agent which sentence is still true.
- **"Just store everything" memory** becomes a pile of confident assertions with no authority, no evidence, and no way to notice a contradiction.
- **Vector databases** add an embedding model, an API key, and a similarity score that is not the same thing as truth.

Veyra treats engineering memory as a **maintained claim about a repository**, not a transcript.

---

## What makes Veyra different

### 1. Memories carry evidence — and evidence is re-checked

A record can anchor itself to a URI, a file, or a function (`path`, `symbol`, `startLine`, `endLine`). Evidence strength is graded, and every read projects the record against the current repository into one of five states:

| Trust state | What it means | What the agent is told |
| --- | --- | --- |
| `trusted` | Evidence resolves and nothing has invalidated it | Use as context; still verify |
| `review_required` | A related file changed, or the record needs a second look | Review before relying |
| `stale` | The anchored code has moved on | Revalidate against the repo |
| `contradicted` | Another record disagrees | Both sides stay visible; the repo wins |
| `insufficient_evidence` | No usable anchor, or it cannot be resolved | Gather evidence first |

This is a read-time projection, not a score frozen at write time. Knowledge that was true last week is allowed to become suspect this week.

### 2. Authority is a ladder, not a vibe

`candidate → derived → canonical`

The write gate writes at most `derived` records; auto-captured observations stay `candidate` until the gate accepts them. `canonical` requires an explicit promotion call; similarity to the current task never confers authority, and a candidate is never treated as truth. The point is simple: **being remembered is not the same as being right.**

### 3. It remembers dead ends

Known failed approaches (`negative`) and known open investigations (`unresolved`) are first-class kinds. They are recalled as *coverage* at the tail of results — visible enough to prevent a repeat, never dressed up as a positive match.

### 4. Contradictions stay visible

When a new record conflicts with an existing one, both sides are kept and linked with a bidirectional `contradicts` edge. Recall attaches a `[CONTRADICTION: … — verify against the repository]` banner, and `unlink <id> contradicts <target>` removes exactly one false edge in both directions. Nothing is silently averaged away.

### 5. Workspace boundaries are structural

Every DSH workspace gets its own SQLite room keyed by workspace identity — never by a path that could escape. Automatic learning stays workspace-local; cross-workspace recall sees only reusable knowledge; publishing to central memory goes through promotion. All writes pass through secret and PII redaction before they touch the store.

### 6. Zero infrastructure

- Storage is `node:sqlite` with FTS5, on disk, outside your repository.
- Retrieval is deterministic: BM25, token coverage, code-anchor affinity, causal facets, relations, and a 14-channel reciprocal-rank fusion. No embedding service, no model call, no network.
- No memory daemon. (The Claude Code plugin does start a small read-only graph UI server on `127.0.0.1:19876` at session start.)

---

## How a memory moves

```text
agent turn
   │
   ├─ write   normalize → redact → conflict check → authority gate → SQLite
   │                                                    └─ derived, never canonical
   │
   └─ read    query
                → FTS5/BM25 + token coverage + anchor affinity + causal + relations
                → weighted composite + 14-channel rank fusion
                → trust projection against the live repository
                → budgeted context (≤ 6,000 chars), whole records only
```

Consolidation runs as a proposal, not an action: duplicate, contradiction, outdated, replacement, and retirement candidates are surfaced for review. Consolidation never merges, deletes, or promotes on its own.

---

## Quick start

**Requirements:** Node.js `>=22.12.0 <25.0.0`. Claude Code with plugin support, or DSH `>=0.1.2-rc.1 <0.3.0-0`.

### Claude Code (recommended)

```text
/plugin marketplace add LoveDoLove/Veyra
/plugin install veyra@veyra
```

Restart Claude Code, then check `/mcp`. Veyra registers twelve MCP tools, three bundled skills, and a `/veyra:graph` command.

Local plugin development:

```sh
claude --plugin-dir /path/to/veyra
```

Legacy global MCP registration:

```sh
npm install -g @lovedolove/veyra
veyra plugin install claude
```

### DeepSeek Harness

```sh
dsh plugin --profile web add @lovedolove/veyra
```

### First five minutes

1. Ask your agent to remember a project constraint — it calls `veyra_remember`.
2. Ask a related question in a later turn; recall injects the record with its trust state.
3. Run `/veyra` for status, `/veyra health` for a quality report.
4. Open `/veyra:graph` or <http://127.0.0.1:19876/veyra> to inspect the graph.

Nothing is written into your repository. The store lives under `$DSH_HOME/veyra` (`~/.dsh/veyra` by default), or wherever `VEYRA_HOME` points. The 0.9.4 storage-root change is not auto-migrated; set `VEYRA_HOME` to reuse an older `~/.veyra` store.

---

## The MCP surface

| Tool | What it does |
| --- | --- |
| `veyra_remember` | Store durable knowledge with optional evidence anchors. Explicit records become `derived`, never `canonical`. |
| `veyra_recall` | Hybrid recall across the workspace; returns records plus a generation id and an optional trace. |
| `veyra_inspect` | Full record: evidence, causal facets, provenance, relations. |
| `veyra_forget` | Soft-forget. Protected or canonical records require an override and a reason. |
| `veyra_promote` | Change authority. `canonical` requires `explicit:true`; `central:true` publishes to central memory. |
| `veyra_feedback` | Record a success or failure outcome, optionally against a recall generation. |
| `veyra_recurrence` | Read-only by default; `autoCandidate` can emit one review candidate. |
| `veyra_health` | Nine quality categories, six finding types, and write-gate accounting. |
| `veyra_code_status` | Code-intelligence index freshness; degrades with guidance instead of guessing. |
| `veyra_change_impact` | Map changed files to affected memories and anchors; optionally propose review candidates. |
| `veyra_stale_ledger` | Paginated ledger of records with `validation: stale`. |
| `veyra_graph` | Local relation and trust graph projection. |

Plus DSH commands (`/veyra recall`, `inspect`, `health`, `promote`, `audit contradictions`, `observatory …`) and a read-only HTTP view at `/veyra`, `/veyra/graph`, `/veyra/record`, and `/veyra/search`.

---

## Honest limits

Veyra is deliberately conservative, and the documentation says where the edges are:

- **Evidence is optional.** Anchors are structurally validated at write time; whether a path resolves is checked at read time. A record without usable evidence reads as `insufficient_evidence`.
- **"Semantic" means token coverage.** Veyra uses deterministic overlap and Jaccard scoring, not embeddings. That is a design choice for locality and reproducibility, not a claim of neural retrieval quality.
- **`canonical` is gated by an explicit flag, not by authentication.** The host is responsible for asking the human before setting it.
- **Claude Code room identity is the canonical project path.** Two sessions on the same checkout intentionally share memory; different checkouts do not.
- **There is a local HTTP server, but no memory daemon.** The Claude Code plugin starts the read-only graph UI at session start; the memory path itself has no background worker.
- **Benchmarks are fixture-based.** The harness covers 45 dimensions, and the capability matrix reports that no recall-quality benchmark was run in this pass. Controlled studies measured a consistency benefit (smaller variance in calls before first edit) at a token cost; they did not find significant token savings. See [BENCHMARK.md](docs/BENCHMARK.md) and [research/](docs/research/).

---

## Documentation

| Start here | Go deeper |
| --- | --- |
| [Technical whitepaper](docs/WHITEPAPER.md) · [技术白皮书](docs/WHITEPAPER.zh-CN.md) | Vision, architecture, core concepts, technical design, roadmap |
| [Memory model](docs/reference/memory-model.md) | Kinds, authority, validation, trust, evidence |
| [Tools](docs/reference/tools.md) · [Commands](docs/reference/commands.md) | The full MCP and CLI surface |
| [Configuration](docs/reference/configuration.md) | Storage root, config keys, environment variables |
| [Code intelligence](docs/reference/code-intelligence.md) | Anchors, freshness, the optional CBM bridge |
| [Benchmark](docs/BENCHMARK.md) · [Capability matrix](docs/capability-matrix.md) | What is measured, and what is only design intent |
| [Agent guides](docs/agent-guides/README.md) · [AGENTS.md](AGENTS.md) | Contributor and coding-agent rules |
| [Changelog](CHANGELOG.md) | Release history |

---

## Contributing

Read [AGENTS.md](AGENTS.md) first; it routes to the task-specific guides. Run the suite with:

```sh
npm test
```

Veyra has no runtime dependencies by design. New modules, dependencies, and schema changes need a justification in the PR.

---

## License

MIT © LoveDoLove

# CodeRAG ↔ Veyra Integration Feasibility Research

**Date:** 2026-11-19  
**Status:** Read-only research phase complete  
**Repositories analyzed:**
- CodeRAG: /home/lovedolove/projects/refs/dsh-coderag (v2.1.1)
- Veyra: /home/lovedolove/projects/Veyra
- CBM: /home/lovedolove/projects/dsh-codebase-memory-mcp

---

## Executive Summary

**Verdict:** Embedding CodeRAG's core capabilities into Veyra is **technically feasible but strategically misaligned**. CodeRAG and Veyra solve orthogonal problems with incompatible architectures. A better path exists: selective capability extraction rather than wholesale integration.

**Key findings:**
1. **Architectural mismatch:** CodeRAG (Python MCP stdio server) vs Veyra (Node.js in-process plugin)
2. **Scope mismatch:** CodeRAG is pure code retrieval; Veyra is engineering memory + RAG + code intelligence
3. **Capability overlap:** Limited—CodeRAG's FTS5+BM25 chunking overlaps with Veyra's existing lexical layer
4. **Strategic fit:** CodeRAG's chunking/indexing could enhance Veyra's RAG pipeline, but full integration breaks modularity

---

## 1. Architecture Comparison

### CodeRAG Architecture (Python MCP Server)

**Core stack:**
- **Language:** Python 3.10-3.12
- **Protocol:** MCP stdio server (19 modules, 32KB searcher, 36KB embed, 24KB indexer)
- **Storage:** SQLite + FTS5 BM25 lexical search
- **Retrieval:** Hybrid FTS5 + optional embeddings, RRF fusion
- **Chunking:** tree-sitter AST-based, language-aware
- **Embeddings:** Optional HTTP backend (numpy required), cached on disk
- **Indexing:** Async background tasks (taskman.py), incremental hash-based skipping
- **Tools:** 4 MCP tools (`code_search`, `code_outline`, `code_index`, `index_status`)

**Dependencies:**
```
mcp>=1.28,<2
tree-sitter>=0.25.2,<0.26
tree-sitter-language-pack>=0.13,<0.14
pathspec>=0.12
numpy (optional, for semantic search)
```

**Key capabilities:**
- Three-tier search fallback: precision → identifier-only OR → full OR with CJK bigrams
- Secret scanning and redaction
- Adaptive concurrency and batch writing
- Language-agnostic (tree-sitter supports 20+ languages)
- Read-only (never modifies code)

### Veyra Architecture (Node.js In-Process Plugin)

**Core stack:**
- **Language:** JavaScript (Node.js, ESM)
- **Protocol:** DSH Cordis plugin (in-process, not MCP)
- **Storage:** Room-isolated SQLite (`$DSH_HOME/veyra/rooms/<roomId>/memory.db`)
- **Retrieval:** 7-dimensional hybrid search (lexical, semantic, memory/causal, relationship graph, RAG+memory unified, provenance, contradictions)
- **Code Intelligence:** Optional CBM peer (separate `dsh-codebase-memory-mcp` plugin, Neo4j-backed AST/call-graph)
- **Tools:** 11 `veyra_*` tools (remember, recall, inspect, promote, forget, feedback, health, recurrence, change_impact, code_status, stale_ledger)

**Current lexical search:**
- FTS5 BM25 (same as CodeRAG's base)
- Exact token/symbol/path match
- No native chunking yet—relies on whole-document or manually structured knowledge entries

**Key capabilities:**
- Engineering memory with authority/validation/confidence/lifecycle
- Workspace isolation (rooms keyed by DSH WorkspaceId)
- Evidence anchors (path + line + note)
- Provenance tracking and contradiction visibility
- Fail-closed safety (candidates never auto-recalled, canonical only from explicit user action)
- RAG knowledge base + engineering memory unified retrieval

### CBM Architecture (Node.js MCP Plugin)

**Core stack:**
- **Language:** Node.js (MCP plugin wrapper)
- **Backend:** External Neo4j-backed code intelligence service
- **Tools:** 6 `cbm_*` tools (projects, search, snippet, trace, arch, search_code)
- **Integration:** Veyra loads it via `src/cbm-bridge.mjs`, degrades gracefully when absent

**Key capabilities:**
- AST-level symbol search (Function, Class, Interface, File nodes)
- Call-graph tracing (inbound/outbound/both, max depth)
- Exact code snippets with line ranges
- Directory-level architecture summaries

---

## 2. Capability Gap Analysis

### What CodeRAG Has That Veyra Lacks

| Capability | CodeRAG | Veyra | Gap Severity |
|------------|---------|-------|--------------|
| **Tree-sitter AST chunking** | ✅ Language-aware, 20+ languages | ❌ No native chunking | **HIGH** |
| **Three-tier FTS5 fallback** | ✅ Precision → identifier-only → full OR + CJK | ⚠️ Single-pass FTS5 | Medium |
| **Adaptive batch indexing** | ✅ Concurrency + batch size from config/machine | ❌ Not applicable (no code indexer) | Low |
| **Incremental hash-based skipping** | ✅ Only re-index changed files | ❌ Not applicable | Low |
| **CJK bigram tokenization** | ✅ Built into FTS5 strategy | ❌ Not needed (non-code content) | Low |
| **Secret scanning at index time** | ✅ Redact before storage | ⚠️ Redact at write time (not at chunk time) | Low |

**Priority 1 gap:** Tree-sitter AST chunking. Veyra's current RAG pipeline has no code-aware chunking—knowledge entries are manually structured or whole-document. CodeRAG's chunker splits code into semantic units (function/class boundaries) with symbol metadata.

**Priority 2 gap:** Multi-tier FTS5 strategy. CodeRAG's precision → identifier → full-OR fallback improves recall without flooding results.

### What Veyra Has That CodeRAG Lacks

| Capability | Veyra | CodeRAG | Strategic Importance |
|------------|-------|---------|----------------------|
| **Engineering memory model** | ✅ Authority/validation/confidence/lifecycle | ❌ Pure retrieval, no memory | **CRITICAL** |
| **Workspace isolation (rooms)** | ✅ Per-workspace DBs | ⚠️ Single index per repo | **CRITICAL** |
| **Provenance & contradiction tracking** | ✅ Origin, verification, both sides visible | ❌ Not applicable | **CRITICAL** |
| **Causal & intent retrieval** | ✅ Why/how/outcome/symptom affinity | ❌ Only lexical+semantic | High |
| **Relationship graph retrieval** | ✅ Updates/extends/derives/resolves | ❌ Not applicable | High |
| **Lifecycle gates** | ✅ Candidates/stale/invalid never surface | ❌ Not applicable | High |
| **CBM integration** | ✅ Optional AST/call-graph layer | ❌ Not applicable | Medium |
| **RAG + Memory unified** | ✅ Single retrieval for both | ❌ Code-only | Medium |

**Core insight:** Veyra is not a code search engine. It's an evidence-backed engineering memory system that happens to support RAG knowledge retrieval. CodeRAG solves a narrower problem extremely well.

---

## 3. Integration Paths & Feasibility

### Path A: Full Integration (Embed Python Engine in Veyra)

**Approach:** Bundle CodeRAG's Python engine as a child process or optional dependency, wire its MCP tools into Veyra's plugin.

**Pros:**
- Gain tree-sitter chunking and multi-tier FTS5 immediately
- Reuse CodeRAG's mature indexing pipeline

**Cons:**
- **Architectural mismatch:** Veyra is in-process Node.js; CodeRAG requires Python 3.10-3.12 + stdio MCP server
- **Dependency explosion:** Adds Python runtime, tree-sitter binaries, numpy (optional), pathspec
- **Storage duplication:** CodeRAG indexes to its own SQLite; Veyra stores in room DBs—no shared state
- **Workspace isolation conflict:** CodeRAG indexes per-repo; Veyra isolates per-workspace (two workspaces on same repo = two rooms)
- **Maintenance burden:** Two indexing systems, two lifecycles, two failure modes
- **Violates AGENTS.md §2 "CBM stays a separate package":** CodeRAG would become a third optional peer, but unlike CBM (which is pure structural intelligence), CodeRAG overlaps with Veyra's core retrieval

**Feasibility:** **Technically possible, strategically harmful.** Breaks Veyra's modularity and fails the "do not introduce architecture without necessity" guardrail (AGENTS.md §2). The Product Evolution Blueprint (P0) prioritizes "reliable learning and automatic utilization"—not adding redundant retrieval backends.

**Verdict:** ❌ **Not recommended.**

---

### Path B: Selective Capability Extraction (Port Chunking Logic)

**Approach:** Extract CodeRAG's tree-sitter chunking logic (chunker.py + parser.py) and reimplement it in Node.js as a Veyra-native module.

**What to port:**
1. **Tree-sitter chunking:** Language-aware function/class boundary detection
2. **Symbol metadata extraction:** Function/class names, signatures, docstrings
3. **Secret scanning:** Redact before chunking (CodeRAG's sanitize.py)

**What NOT to port:**
- Full indexing pipeline (indexer.py, taskman.py)—Veyra doesn't need background code indexing
- Multi-tier FTS5 fallback—nice-to-have, not critical
- Embedding backend—Veyra already has semantic retrieval via Jaccard overlap
- Walker/config/admin CLI—Veyra operates on knowledge entries, not whole repos

**Pros:**
- Enables code-aware chunking for Veyra's RAG pipeline without adding Python dependency
- Keeps Veyra's single-language, in-process architecture
- tree-sitter has official Node.js bindings (`tree-sitter` npm package)
- Incremental: add chunking first, refine FTS5 strategy later if needed

**Cons:**
- Requires porting ~800 lines of Python (chunker.py + parser.py + sanitize.py)
- tree-sitter Node.js bindings may differ from Python API
- Need language grammars (`tree-sitter-language-pack` equivalent)—npm has per-language packages

**Feasibility:** **High.** tree-sitter's Node.js bindings are mature. Chunking logic is self-contained (no deps on indexer/taskman/searcher). Estimated effort: 2-3 days for chunker port + tests.

**Strategic fit:** **Strong.** Addresses Veyra's #1 gap (no code-aware chunking) without violating architectural principles. Aligns with Product Evolution Blueprint P1 (progressive understanding) by improving how Veyra structures code knowledge.

**Verdict:** ✅ **Recommended.**

---

### Path C: Interop Layer (Veyra Calls CodeRAG as External Service)

**Approach:** Keep CodeRAG as a separate MCP plugin, have Veyra optionally query it via MCP protocol for code chunks when building knowledge entries.

**Pros:**
- Zero code porting
- CodeRAG stays independently maintained

**Cons:**
- **Storage duplication:** CodeRAG builds its own index; Veyra must still store results in room DBs
- **Workspace isolation conflict:** CodeRAG indexes per-repo, unaware of DSH workspace boundaries
- **Retrieval authority mismatch:** CodeRAG returns raw chunks; Veyra needs evidence-anchored memory records with authority/validation/confidence
- **No unified lifecycle:** CodeRAG's index lifecycle is separate from Veyra's memory lifecycle
- **Same maintenance burden as Path A** without the integration benefits

**Feasibility:** **Medium.** MCP interop is possible, but solving the workspace/authority/lifecycle mismatches requires complex adapter logic.

**Verdict:** ⚠️ **Viable but low ROI.** Easier to port chunking (Path B) than to wire two systems with incompatible data models.

---

## 4. Capability Delta Summary

### CodeRAG → Veyra Extraction Priority

| Capability | Extraction Complexity | Strategic Value | Recommendation |
|------------|----------------------|-----------------|----------------|
| Tree-sitter AST chunking | Medium (port 800 lines) | **HIGH** | ✅ Extract |
| Multi-tier FTS5 fallback | Low (tune query logic) | Medium | ⚠️ Consider after chunking |
| Incremental hash-based indexing | N/A | Low | ❌ Not applicable (Veyra doesn't index repos) |
| Adaptive concurrency | N/A | Low | ❌ Not applicable |
| CJK bigram tokenization | Low (FTS5 config) | Low | ⚠️ If needed for non-English docs |
| Secret scanning at chunk time | Low (reuse Veyra's redact.mjs) | Medium | ⚠️ Extend existing redaction |

**Key insight:** Only tree-sitter chunking offers transformative value. The rest are incremental FTS5 optimizations that can be added later if needed.

---

## 5. Technical Risks & Mitigations

### Risk 1: tree-sitter Node.js API Differences

**Risk:** Python `tree-sitter` API may differ from Node.js bindings.

**Mitigation:** 
- Both APIs are official and stable
- Node.js bindings are mature (`tree-sitter` npm package used by VS Code, GitHub)
- AST query patterns (S-expressions) are language-agnostic
- Prototype chunker with one language (JavaScript) first, validate against CodeRAG's test fixtures

### Risk 2: Language Grammar Availability

**Risk:** CodeRAG uses `tree-sitter-language-pack` (Python); Node.js uses per-language packages (`tree-sitter-javascript`, `tree-sitter-python`, etc.)

**Mitigation:**
- npm has official packages for 20+ languages
- Veyra can start with top 5 languages (JS, TS, Python, Java, Go)
- Fallback to whole-document chunking for unsupported languages

### Risk 3: Performance (Node.js vs Python)

**Risk:** tree-sitter parsing may be slower in Node.js.

**Mitigation:**
- tree-sitter is written in C; both Python and Node.js use native bindings
- Chunking is I/O-bound (file reading), not CPU-bound
- Veyra doesn't need real-time indexing—chunks are prepared once per knowledge entry

### Risk 4: Maintenance Burden

**Risk:** Ported code diverges from CodeRAG upstream.

**Mitigation:**
- Extract only the chunking logic (self-contained, stable)
- CodeRAG's chunker.py hasn't changed significantly since v2.0
- If CodeRAG adds new languages/heuristics, Veyra can selectively adopt them

---

## 6. Integration Roadmap (Path B)

### Phase 1: Proof of Concept (1 week)

**Goal:** Validate tree-sitter Node.js chunking works.

**Tasks:**
1. Install `tree-sitter` + `tree-sitter-javascript` npm packages
2. Port CodeRAG's `chunker.py:chunk_file()` function to Node.js
3. Write unit tests against CodeRAG's test fixtures (tests/fixtures/tiny/, tests/fixtures/decl/)
4. Compare output with CodeRAG's chunks (same boundaries, same metadata)

**Success criteria:** 
- JavaScript file chunking matches CodeRAG's output
- Chunks respect function/class boundaries
- Symbol names and docstrings extracted correctly

### Phase 2: Multi-Language Support (2 weeks)

**Goal:** Extend chunker to top 5 languages.

**Tasks:**
1. Add tree-sitter grammars: `tree-sitter-typescript`, `tree-sitter-python`, `tree-sitter-java`, `tree-sitter-go`
2. Port language-specific heuristics from `chunker.py` (e.g., Python class detection, Go package handling)
3. Add fallback for unsupported languages (whole-document chunks)
4. Test against CodeRAG's language-specific fixtures

**Success criteria:**
- 5 languages supported with correct boundaries
- Fallback doesn't crash on unsupported languages

### Phase 3: Veyra Integration (1 week)

**Goal:** Wire chunker into Veyra's knowledge entry pipeline.

**Tasks:**
1. Add `src/code/chunker.mjs` module to Veyra
2. Extend `veyra_remember` to optionally chunk code files before storing
3. Store chunk metadata (symbol, line range) in evidence anchors
4. Update `veyra_recall` to leverage chunk boundaries in lexical search

**Success criteria:**
- `veyra_remember({ evidence: [{ path: "src/foo.js" }] })` auto-chunks if the file is code
- Recall results include chunk-level context (function name, not whole file)
- Existing non-code knowledge entries unaffected

### Phase 4: FTS5 Multi-Tier Strategy (Optional, 1 week)

**Goal:** Improve recall with CodeRAG's precision → identifier → full-OR fallback.

**Tasks:**
1. Extend Veyra's FTS5 query builder (in `src/retrieve.mjs`)
2. Try precision match first (all tokens), fall back to identifier-only OR, then full OR
3. Benchmark recall improvement on Veyra's test corpus

**Success criteria:**
- No regression in existing recall quality
- Measurable improvement on multi-token code queries

---

## 7. Cost-Benefit Analysis

### Path A (Full Integration)

**Costs:**
- 2-3 weeks integration + testing
- Python runtime dependency
- Storage duplication
- Ongoing maintenance for two indexing systems
- Architectural complexity (violates Veyra's in-process design)

**Benefits:**
- Immediate access to all CodeRAG features
- No porting effort

**ROI:** **Negative.** High cost, marginal benefit over Path B.

### Path B (Selective Extraction)

**Costs:**
- 4-5 weeks total (PoC → multi-language → integration → FTS5 tuning)
- ~1200 lines of new code (chunker + tests)
- tree-sitter npm packages added to Veyra

**Benefits:**
- Solves Veyra's #1 capability gap (no code-aware chunking)
- Keeps single-language, in-process architecture
- Enables chunk-level evidence anchors (better provenance)
- Improves RAG knowledge quality for code-heavy projects
- No dependency on external Python engine

**ROI:** **Strongly positive.** Medium cost, high strategic value, no architectural compromise.

### Path C (Interop Layer)

**Costs:**
- 2 weeks adapter logic
- Storage duplication
- Workspace/authority mismatch complexity

**Benefits:**
- No porting effort
- CodeRAG stays independent

**ROI:** **Neutral.** Low effort, but same storage/lifecycle problems as Path A.

---

## 8. Recommendations

### Immediate Actions (Next 4-6 Weeks)

1. **Pursue Path B:** Extract and port CodeRAG's tree-sitter chunking logic to Veyra.
   - **Phase 1 (PoC):** 1 week, JavaScript-only chunker
   - **Phase 2 (Multi-language):** 2 weeks, add TypeScript/Python/Java/Go
   - **Phase 3 (Integration):** 1 week, wire into `veyra_remember`
   - **Phase 4 (FTS5 tuning):** Optional, 1 week if recall needs improvement

2. **Do NOT pursue Path A:** Full integration violates Veyra's architectural principles and adds minimal value over Path B.

3. **Defer Path C:** Interop is viable but offers no advantage over porting—revisit only if CodeRAG adds capabilities Veyra urgently needs but cannot port.

### Strategic Considerations

**From Product Evolution Blueprint (P0-P2):**

- **P0 (Reliable learning):** Chunking directly improves learning quality by giving Veyra finer-grained evidence anchors (function-level, not file-level).
- **P1 (Progressive understanding):** Chunk-level provenance enables better context navigation ("this fix applies to `authenticate()`, lines 45-67").
- **P2 (Skill evolution):** Not directly impacted—chunking is retrieval infrastructure, not capability synthesis.

**Alignment:** Path B strongly aligns with P0 and P1. It's an infrastructure improvement that makes Veyra's core loop (observe → distill → recall) more precise.

### Long-Term Vision

**CodeRAG's role:** CodeRAG remains a standalone code retrieval engine for projects that need pure code search without memory/provenance. It's a reference implementation of tree-sitter + FTS5 + RRF fusion.

**Veyra's role:** Veyra is the engineering memory layer that learns from experience, not a code indexer. By extracting CodeRAG's chunking logic, Veyra gains code-awareness without becoming a search engine.

**CBM's role:** CBM provides AST/call-graph structural intelligence (caller/callee tracing, architecture views). It complements Veyra's memory and CodeRAG's chunking but solves a third orthogonal problem (graph navigation).

**The three-layer stack:**
1. **CBM** (bottom): Structural code intelligence (AST, call graph, architecture)
2. **Veyra** (middle): Engineering memory + RAG + code-aware chunking (via extracted CodeRAG logic)
3. **Agent** (top): Uses all three as needed—CBM for tracing, Veyra for learning/recall, CodeRAG (if installed) for pure code search

---

## 9. Capability Gap After Path B

After extracting chunking, Veyra will still lack:

| CodeRAG Capability | Veyra Post-Path-B | Worth Adding? |
|--------------------|-------------------|---------------|
| Async background indexing | ❌ | **No** — Veyra doesn't index whole repos |
| Incremental hash-based skipping | ❌ | **No** — Not applicable to memory entries |
| Adaptive concurrency | ❌ | **No** — Not applicable |
| RRF fusion (lexical + vector) | ⚠️ Partial (Jaccard, not embeddings) | **Maybe** — If semantic search proves insufficient |
| Embedding HTTP backend | ❌ | **Maybe** — Veyra uses Jaccard overlap; embeddings are overkill for memory recall |
| Admin CLI | ❌ | **No** — Veyra has `/veyra` commands and WebUI |

**Key insight:** After Path B, 90% of CodeRAG's value is captured. The remaining 10% (RRF fusion, embeddings) can be added later if Veyra's semantic retrieval (currently Jaccard-based) proves insufficient.

---

## 10. Conclusion

**Embedding CodeRAG wholesale into Veyra is technically feasible but strategically wrong.** CodeRAG and Veyra solve different problems with incompatible architectures. The right path is **selective extraction:**

1. **Port tree-sitter chunking** from CodeRAG to Veyra (Path B)
2. **Optionally refine FTS5 strategy** (multi-tier fallback) if needed
3. **Keep CodeRAG as a standalone plugin** for pure code search use cases
4. **Keep CBM as a separate peer** for AST/call-graph intelligence

**Estimated effort for Path B:** 4-6 weeks (PoC → multi-language → integration → optional FTS5 tuning)

**Expected outcome:** Veyra gains code-aware chunking without sacrificing its single-language, in-process architecture. RAG knowledge quality improves (function-level evidence anchors). Engineering memory becomes more precise.

**Next step:** Prototype Phase 1 (tree-sitter JavaScript chunker) to validate Node.js feasibility before committing to full integration.

---

## Appendix A: Key Files Analyzed

### CodeRAG
- `README.md` — Product overview, 4 MCP tools
- `src/dsh_coderag/server.py` (18KB) — MCP server, tool schemas
- `src/dsh_coderag/indexer.py` (24KB) — SQLite schema, indexing writer
- `src/dsh_coderag/searcher.py` (32KB) — FTS5 BM25, multi-tier fallback, RRF fusion
- `src/dsh_coderag/embed.py` (36KB) — Optional embedding backend, caching
- `src/dsh_coderag/chunker.py` (14KB) — Tree-sitter AST chunking
- `src/dsh_coderag/vectors.py` (17KB) — Vector storage, cosine similarity
- `pyproject.toml` — Dependencies (mcp, tree-sitter, pathspec, numpy optional)

### Veyra
- `docs/agent-guides/architecture.md` — Product identity, scope, layering
- `docs/agent-guides/cbm-integration.md` — CBM optional peer, degraded mode
- `docs/reference/memory-model.md` — Authority/validation/confidence/lifecycle
- `docs/PRODUCT-EVOLUTION-BLUEPRINT.md` — P0-P2 priorities
- `src/retrieve.mjs` — 7-dimensional hybrid search
- `src/cbm-bridge.mjs` — CBM wrapper, null-object degradation
- `AGENTS.md` — Non-negotiable guardrails

### CBM
- `README.md` — AST/call-graph intelligence
- `src/engine.mjs` — Index lifecycle, Neo4j backend wrapper
- `src/tools.mjs` — 6 cbm_* tools (projects, search, snippet, trace, arch, search_code)

---

## Appendix B: Glossary

- **AST:** Abstract Syntax Tree (parse tree of source code)
- **BM25:** Best Match 25 (probabilistic ranking function for full-text search)
- **CBM:** Codebase Memory (Neo4j-backed AST/call-graph plugin)
- **FTS5:** SQLite Full-Text Search version 5
- **MCP:** Model Context Protocol (stdio or SSE server for AI tools)
- **RRF:** Reciprocal Rank Fusion (method to combine multiple rankings)
- **Room:** Veyra's workspace isolation unit (one per DSH WorkspaceId)
- **tree-sitter:** Incremental parsing library for syntax highlighting and code analysis

---

**End of Report**

---

## 11. PoC-First Strategy (UPDATED 2026-11-20)

**USER DIRECTIVE:** Do not rush into integration. Validate tree-sitter chunking with real code first, measure retrieval improvement, then decide.

### Why PoC First

**The core question:** Does code-aware chunking measurably improve Veyra's ability to surface the right engineering memory for a given task?

**What we don't know yet:**
1. How much does function-level evidence improve recall precision vs whole-file anchors?
2. Does chunking reduce noise (irrelevant context) or increase signal (relevant experience)?
3. What's the failure mode when a chunk boundary splits a relevant code pattern?
4. Do agents actually use chunk-level context better than file-level summaries?

**Code chunking ≠ automatic memory.** Tree-sitter gives us *where* to split code. It doesn't tell us *what* to remember, *why* it matters, or *when* to recall it. Those are Veyra's core problems—and they're orthogonal to chunking.

### PoC Success Criteria

**Measurable:** Build a before/after comparison on real Veyra codebase knowledge:

1. **Baseline (no chunking):** 
   - Record 5-10 engineering decisions with whole-file evidence anchors (e.g., "src/retrieve.mjs line 45-67: hybrid search combines 7 dimensions")
   - Test recall: query "how does Veyra rank search results?" and measure precision (top-3 hits are relevant) + context quality (returned text contains the actual answer)

2. **Chunked (tree-sitter):**
   - Re-record the same 5-10 decisions with function-level chunks (e.g., "src/retrieve.mjs:`rankResults()` lines 45-67")
   - Test recall with the same queries
   - Measure: (a) precision delta, (b) context noise reduction (fewer irrelevant lines in returned chunks), (c) agent comprehension (can the agent extract the answer faster?)

3. **Pass threshold:** Chunking must improve at least 2 of 3: precision, noise, comprehension. If it doesn't, tree-sitter isn't worth the complexity.

### PoC Scope

**What to build:**
- Minimal Node.js tree-sitter chunker (JavaScript + TypeScript only)
- ~200 lines: parse file → walk AST → emit chunks with `{symbol, lines, text}`
- Test against Veyra's own `src/` directory (10-15 files, ~3K lines total)
- Compare retrieval quality before/after on 5 real engineering decisions

**What NOT to build:**
- Multi-language support (add later if PoC succeeds)
- FTS5 integration (manual insertion into test DB is fine)
- Production integration with `veyra_remember` (PoC is standalone)
- Secret scanning (not needed for Veyra's own code)

**Estimated effort:** 3-4 days (chunker + tests + before/after eval)

### Decision Gates

| Outcome | Action |
|---------|--------|
| **Strong improvement (>20% precision gain, noise reduced by >30%)** | Proceed to Phase 2 (multi-language + integration) |
| **Marginal improvement (5-20% precision, <30% noise)** | Re-evaluate: is the complexity worth it? Consider simpler heuristics (e.g., split on double-newline + function signature regex) |
| **No improvement or regression** | Reject tree-sitter integration. Invest in other P0 priorities (automatic learning quality, lifecycle gates, contradiction resolution) |

---

## 12. Veyra's Core Mission (Strategic North Star)

**From user directive 2026-11-20:**

> "让 Coding Agent 能够自动记忆、自动检索、自动理解过去的工程经验，并在适当的时候主动运用这些记忆来协助自己。"

**Translation:** Enable coding agents to automatically remember, retrieve, understand past engineering experience, and proactively apply it when appropriate.

### What This Means for Feature Decisions

**Veyra is NOT:**
- A code search engine (that's CodeRAG's job)
- A documentation system (that's a wiki's job)
- An AST navigator (that's CBM's job)

**Veyra IS:**
- An engineering memory system that learns from experience
- A provenance-preserving knowledge graph that tracks why decisions were made
- An automatic recall layer that surfaces applicable knowledge without manual lookup

**Feature acceptance test:** Before adding any capability, ask:

1. **Does it improve automatic learning?** (Observation → distillation → durable knowledge)
2. **Does it improve recall quality?** (Right knowledge, right time, right context)
3. **Does it improve applicability judgment?** (Is this memory still valid? Does it apply to this task?)

If the answer to all three is "no", the feature is scope creep.

### Tree-Sitter Chunking Against This Mission

**How it could help:**
- Better evidence anchors → more precise recall (function-level vs file-level)
- Less noise in returned context → faster agent comprehension
- Symbol metadata → stronger link between "what changed" and "why it changed"

**What it doesn't solve:**
- **Automatic distillation:** Chunking doesn't decide what's worth remembering
- **Applicability:** Chunking doesn't tell us if a 3-month-old fix still applies
- **Provenance:** Chunking doesn't track why a decision was made or who made it

**Verdict:** Chunking is infrastructure that *enables* better memory, but it's not the memory itself. PoC must prove it actually improves P0 (reliable learning + automatic utilization), not just "we can chunk code now."

---

## 13. Updated Recommendations (Post-User Directive)

### Immediate Actions (Next 1-2 Weeks)

1. **Build PoC (3-4 days):**
   - Minimal tree-sitter chunker (JS + TS only)
   - Test on Veyra's own codebase (5-10 engineering decisions)
   - Measure before/after recall quality with objective metrics

2. **Evaluate PoC (1 day):**
   - If strong improvement → proceed to Phase 2 (multi-language + integration)
   - If marginal → re-evaluate complexity vs simpler heuristics
   - If no improvement → reject, focus on P0 priorities instead

3. **Do NOT start Phase 2 before PoC passes decision gate**

### Long-Term Strategic Adjustments

**Original Path B timeline (4-6 weeks):**
- Phase 1 (PoC): 1 week
- Phase 2 (Multi-language): 2 weeks
- Phase 3 (Integration): 1 week
- Phase 4 (FTS5 tuning): 1 week

**Revised timeline (PoC-gated):**
- **Phase 0 (PoC validation): 1 week** ← NEW, must pass before Phase 1
- Phase 1 (Production chunker): 1 week (only if PoC succeeds)
- Phase 2 (Multi-language): 2 weeks (only if Phase 1 proves value in production)
- Phase 3 (Integration): 1 week (conditional)
- Phase 4 (FTS5 tuning): Optional, only if recall metrics justify it

**Total investment:** 1 week upfront (PoC), then 4-5 weeks conditional on success.

### What Else to Learn From Reference Projects

**Beyond CodeRAG, continue researching:**
- **Automatic distillation heuristics:** How do other memory systems decide what's worth keeping?
- **Applicability scoring:** How do knowledge graphs judge "is this still valid?"
- **Contradiction resolution:** How do other systems surface both sides without auto-resolving?
- **Provenance tracking:** How do wikis/documentation systems preserve edit history + rationale?

**Criteria for adopting techniques:**
- Must directly serve P0 (automatic learning + recall + utilization)
- Must preserve Veyra's fail-closed safety (candidates never auto-recalled, canonical only from explicit user action)
- Must not break workspace isolation or provenance
- Must not add dependencies unless transformative (tree-sitter is borderline; embeddings are not)

---

## Appendix C: PoC Evaluation Template

### Before/After Comparison Structure

**Setup:**
1. Select 5-10 engineering decisions from Veyra's own development (e.g., "why does hybrid search use 7 dimensions?", "why are candidates never auto-recalled?", "how does workspace isolation work?")
2. Record each decision in `veyra_remember` with evidence anchors

**Baseline (whole-file anchors):**
```javascript
await veyra_remember({
  title: "Hybrid search combines 7 retrieval dimensions",
  body: "Lexical (FTS5 BM25), semantic (Jaccard), memory/causal (intent affinity), relationship graph, RAG+memory unified, provenance, contradictions. Each dimension scores independently, then RRF fusion ranks results.",
  evidence: [
    { path: "src/retrieve.mjs", note: "lines 1-150: hybrid search implementation" }
  ]
})
```

**Chunked (function-level anchors):**
```javascript
await veyra_remember({
  title: "Hybrid search combines 7 retrieval dimensions",
  body: "...",
  evidence: [
    { path: "src/retrieve.mjs", note: "hybridRecall() lines 45-120: RRF fusion of 7 scorers" },
    { path: "src/retrieve.mjs", note: "lexicalScore() lines 200-230: FTS5 BM25 match" },
    { path: "src/retrieve.mjs", note: "semanticScore() lines 250-280: Jaccard overlap" }
  ]
})
```

**Test queries:**
1. "How does Veyra rank search results?"
2. "Why does Veyra use BM25?"
3. "What retrieval dimensions does Veyra combine?"

**Metrics:**
- **Precision@3:** Are the top 3 recall results relevant?
- **Context noise:** How many irrelevant lines are in the returned text?
- **Agent comprehension time:** How many reasoning steps to extract the answer? (proxy: token count of agent's "I found X" response)

**Pass criteria:**
- Precision improves by >20% OR
- Context noise reduces by >30% OR
- Agent comprehension improves (subjective but measurable via token count)

At least 2 of 3 must improve. If only 1 improves, or if any metric regresses significantly (>20%), reject tree-sitter integration.

---

**END OF UPDATES**

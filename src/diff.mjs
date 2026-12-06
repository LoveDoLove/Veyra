/**
 * Veyra — how a new claim relates to existing memory.
 *
 * Adapted from Mnemon `Diff` (ADD / DUPLICATE / CONFLICT / UPDATE) using
 * Jaccard token overlap only. OpenViking merge_policy is the hard rule:
 * similarity identifies review candidates; it is never identity and
 * never permission to silently merge or drop a fact.
 */

import { jaccard, hasNegation, hasReplacementLanguage } from './text.mjs'

export const DIFF = Object.freeze({
  ADD: 'add',
  DUPLICATE: 'duplicate',
  CONFLICT: 'conflict',
  UPDATE: 'update',
})

/**
 * Capture-template lines emitted by `distillBuffer` describe WHAT was touched,
 * not WHAT was asserted. Comparing them measures the capture template, not the
 * engineering fact, so they are excluded from claim comparison only.
 *
 * `Verified outcome:` is excluded because `testOutcomeFrom` can only ever emit
 * the fixed enum `test-passed` / `test-failed` — it carries no claim text.
 * `Symptom:` / `Root cause:` / `Remedy:` DO carry asserted content and are kept.
 *
 * Nothing is removed from the record: `evidence[]`, `source.files`,
 * `source.tools` and `source.symbols` remain byte-for-byte unchanged and are
 * used only as supporting subject evidence by `evolve.mjs`.
 */
const TEMPLATE_LINES = /^(Files touched|Tools|Symbols|Verified outcome|Agent)\s*:/i

/** Titles that only echo a path or a tool call carry no assertion. */
const TITLE_ECHO = /^(Worked on|Fix: work on|Used veyra_\w+)\b/i

export function claimText(record) {
  if (typeof record === 'string') return record
  if (!record) return ''
  const kept = []
  for (const line of String(record.body || '').split('\n')) {
    const text = line.trim()
    if (!text || TEMPLATE_LINES.test(text)) continue
    kept.push(text)
  }
  const rawTitle = String(record.title || '').trim()
  const title = TITLE_ECHO.test(rawTitle) ? '' : rawTitle
  return [title, ...kept].filter(Boolean).join('\n')
}

function recordText(record) {
  return claimText(record)
}

export const MIN_CONFLICT_SIM = 0.35

// A restated cause is the duplicate that matters: two records stating the same
// Root cause are one lesson, even when their bodies differ by 400 chars of
// template lines. Measured on the live room: identical causes score 1.000,
// rewording scores 0.727-0.909, and different causes score <=0.278, so 0.7
// separates them with margin on both sides.
export const CAUSE_FACET_SIM = 0.7
const CAUSE_LINE = /^\s*Root cause:\s*(.+)$/im

export function extractCauseLine(record) {
  const text = `${record?.title || ''}\n${record?.body || ''}`
  const match = text.match(CAUSE_LINE)
  return match ? match[1].trim() : ''
}

function classify(tokenSim, newText, existingText, { subjectShared = false } = {}) {
  const isExtension = newText.length > existingText.length + existingText.length / 4
  const polarityMismatch = hasNegation(newText) !== hasNegation(existingText)
  const replacementNew = hasReplacementLanguage(newText)
  const replacementExisting = hasReplacementLanguage(existingText)

  // Near-verbatim restatement, not a new fact and not an extension.
  if (tokenSim > 0.9 && !isExtension) {
    return polarityMismatch ? DIFF.CONFLICT : DIFF.DUPLICATE
  }

  // Polarities (negation) only signal a conflict when there is a minimum
  // topical / lexical overlap. Unrelated records with negation must not be
  // classified as conflicts.
  if (polarityMismatch && tokenSim >= MIN_CONFLICT_SIM) return DIFF.CONFLICT

  // Replacement wording ("instead of", "switched from", "rather than") is
  // evidence of direction, not proof of a shared subject. It may only produce
  // a conflict when the claims clear the same lexical floor as polarity
  // conflicts AND stored provenance anchors both to a shared subject. Below
  // the floor it can still be a directional update (which may clear the
  // independent supersede gate), but wording alone must never manufacture a
  // contradiction (Issue #3). A shared path with no shared claim token is not
  // a shared subject, so it stays ADD.
  if ((replacementNew || replacementExisting) && subjectShared && tokenSim > 0) {
    return tokenSim >= MIN_CONFLICT_SIM ? DIFF.CONFLICT : DIFF.UPDATE
  }

  if (tokenSim < 0.5) return DIFF.ADD
  return DIFF.UPDATE
}

/**
 * Compare `incoming` against `records`. Returns the strongest match and
 * an overall suggestion. Never merges records.
 */
export function diffMemory(incoming, records, { limit = 8 } = {}) {
  const newText = typeof incoming === 'string' ? incoming : recordText(incoming)
  const incomingCause = typeof incoming === 'string' ? '' : extractCauseLine(incoming)
  const list = Array.isArray(records) ? records : []
  const matches = []
  for (const rec of list) {
    if (!rec || rec.forgotten) continue
    const existingText = recordText(rec)
    const similarity = jaccard(newText, existingText)
    const recordCause = extractCauseLine(rec)
    const causeSimilarity = incomingCause && recordCause ? jaccard(incomingCause, recordCause) : 0
    // Zero lexical overlap must not discard the pair outright: an explicit
    // replacement ("switched from X to Y") is defined by differing words.
    // Pairs with no claim text on either side have nothing to relate.
    if (similarity <= 0 && (!newText.trim() || !existingText.trim())) continue
    matches.push({
      id: rec.id,
      record: rec,
      similarity,
      causeSimilarity,
      suggestion: classify(similarity, newText, existingText, {
        subjectShared: sharesSubject(incoming, rec),
      }),
    })
  }
  matches.sort((a, b) => b.similarity - a.similarity)
  // A matching cause outranks additive wording drift: the bodies differ because
  // one turn touched more files, not because the lesson differs. Conflict is
  // never overridden, and a record with no facet can never match.
  for (const m of matches) {
    if (m.causeSimilarity >= CAUSE_FACET_SIM && m.suggestion !== DIFF.CONFLICT) m.suggestion = DIFF.DUPLICATE
  }
  const causeDuplicate = matches.some((m) => m.causeSimilarity >= CAUSE_FACET_SIM)
  const top = matches.slice(0, Math.max(1, limit))
  let suggestion = DIFF.ADD
  if (top.length > 0) {
    suggestion = top[0].suggestion
    if (top.some((m) => m.suggestion === DIFF.DUPLICATE)) suggestion = DIFF.DUPLICATE
    else if (top.some((m) => m.suggestion === DIFF.CONFLICT) && suggestion !== DIFF.DUPLICATE) {
      suggestion = DIFF.CONFLICT
    }
  }
  return { suggestion, matches: top, causeDuplicate }
}

export function strongestMatch(diff, kind) {
  return (diff?.matches || []).find((m) => m.suggestion === kind) || null
}

/**
 * Directional replacement evidence: the incoming claim states a replacement
 * the older one does not. Symmetric markers ("never") are polarity, not
 * replacement, so requiring the asymmetry is what keeps a plain polarity flip
 * from ever authorizing a lifecycle change.
 */
export function replacementEvidence(record) {
  return hasReplacementLanguage(claimText(record))
}

/** Normalize an evidence path for comparison: strip `./`, line suffixes, `\`. */
export function normalizeEvidencePath(p) {
  if (typeof p !== 'string') return ''
  return p.replace(/^(?:\.\/|\.\\)/, '').replace(/(?::\d+(?:-\d+)?|#L?\d+(?:-L?\d+)?|:L\d+(?:-L\d+)?)$/, '').replace(/\\/g, '/').trim()
}

/**
 * Merge evidence arrays, deduplicating by the path:note:uri:anchor key.
 * Cap at 32 entries. The key is storage identity, never similarity.
 */
export function mergeEvidence(existing, incoming) {
  const seen = new Set()
  const out = []
  for (const item of [...(existing || []), ...(incoming || [])]) {
    if (!item) continue
    const key = typeof item === 'string'
      ? item
      : `${item.path || ''}:${item.note || ''}:${item.uri || ''}:${item.anchor || ''}`
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out.slice(0, 32)
}

/**
 * Subject compatibility, derived ONLY from stored provenance. Supporting
 * evidence for a lifecycle decision — it never contributes to claim
 * similarity and can never by itself produce an UPDATE.
 */
export function sharesSubject(a, b) {
  const clean = normalizeEvidencePath
  const paths = (record) => {
    const out = new Set()
    for (const item of record?.evidence || []) {
      const p = clean(item?.path)
      if (p) out.add(p)
    }
    for (const item of record?.source?.files || []) {
      const p = clean(item)
      if (p) out.add(p)
    }
    return out
  }
  const left = paths(a)
  const right = paths(b)
  if (!left.size || !right.size) return false
  for (const path of left) if (right.has(path)) return true
  return false
}

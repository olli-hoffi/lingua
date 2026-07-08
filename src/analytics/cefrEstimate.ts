import type { Band } from '../content/types'
import type { ContentStore } from '../content/store'
import type { CardRow, ReviewLogRow } from '../db/schema'
import { MASTERED_STABILITY } from '../srs/config'
import { lexemeKnowledge, topicMastered } from '../srs/mastery'

const BAND_ORDER: Band[] = ['a1', 'a2', 'b1', 'b2']
const PASS_SCORE = 0.8
const ACC_WINDOW_DAYS = 14
const MIN_BAND_REVIEWS = 30

export interface CefrEstimate {
  /** Highest band earned in order, or A0 before A1 is earned. */
  level: 'A0' | Uppercase<Band>
  nextBand: Uppercase<Band> | null
  /** Integer percent toward earning the next band. */
  pctToNext: number
  /** "~ 7 months" | "> 12 months" | "collecting data" */
  pathToB2: string
  bandScores: Record<Band, number>
}

/**
 * Deliberately coarse (the brief's formula): per band,
 * bandScore = 0.55*vocab + 0.35*grammar + 0.10*acc, where vocab is mean
 * lexeme knowledge over loaded packs, grammar is the mastered-topics share,
 * and acc is 14-day first-attempt accuracy. Under 30 band reviews the acc
 * weight folds into vocab. Based on loaded content only; no false precision.
 */
export function estimateCefr(
  cards: CardRow[],
  logs: ReviewLogRow[],
  store: ContentStore,
  now: number,
): CefrEstimate {
  const cardsByItem = new Map<string, CardRow[]>()
  for (const c of cards) {
    if (c.orphaned) continue
    const list = cardsByItem.get(c.itemId) ?? []
    list.push(c)
    cardsByItem.set(c.itemId, list)
  }

  const scores = {} as Record<Band, number>
  for (const band of BAND_ORDER) {
    const lexemes = store.lexemesByFreq().filter((l) => l.cefr === band)
    const topics = store.allGrammar().filter((t) => t.cefr === band)

    const vocab =
      lexemes.length > 0
        ? lexemes.reduce((s, l) => s + lexemeKnowledge(cardsByItem.get(l.id) ?? []), 0) /
          lexemes.length
        : 0

    const grammar =
      topics.length > 0
        ? topics.filter((t) => {
            const card = (cardsByItem.get(t.id) ?? []).find((c) => c.cardType === 'grammar')
            const topicLogs = logs.filter((l) => l.itemId === t.id && l.firstAttempt)
            return topicMastered(card, topicLogs)
          }).length / topics.length
        : 1 // a band with no grammar content cannot be held back by grammar

    const cutoff = now - ACC_WINDOW_DAYS * 86400000
    const bandLogs = logs.filter((l) => {
      if (!l.firstAttempt || l.ts < cutoff || l.exerciseType === 'presentation') return false
      const itemBand = store.lexemeById(l.itemId)?.cefr ?? store.grammarById(l.itemId)?.cefr
      return itemBand === band
    })
    const acc = bandLogs.length > 0 ? bandLogs.filter((l) => l.correct).length / bandLogs.length : 0

    scores[band] =
      bandLogs.length < MIN_BAND_REVIEWS
        ? 0.65 * vocab + 0.35 * grammar
        : 0.55 * vocab + 0.35 * grammar + 0.1 * acc
  }

  let level: CefrEstimate['level'] = 'A0'
  let nextBand: CefrEstimate['nextBand'] = 'A1'
  for (const band of BAND_ORDER) {
    if (scores[band] >= PASS_SCORE) {
      level = band.toUpperCase() as Uppercase<Band>
      const idx = BAND_ORDER.indexOf(band)
      nextBand = (BAND_ORDER[idx + 1]?.toUpperCase() as Uppercase<Band>) ?? null
    } else break
  }
  const pctToNext =
    nextBand === null
      ? 100
      : Math.min(99, Math.round((scores[nextBand.toLowerCase() as Band] / PASS_SCORE) * 100))

  return {
    level,
    nextBand,
    pctToNext,
    pathToB2: pathToB2(cards, logs, store, now),
    bandScores: scores,
  }
}

/**
 * Remaining mastery units / trailing-14-day pace, bucketed. A mastery unit is
 * an unmastered lexeme or grammar topic in the loaded packs; pace counts
 * cards whose logged stabilityAfter crossed the mastery bar in the window.
 */
function pathToB2(
  cards: CardRow[],
  logs: ReviewLogRow[],
  store: ContentStore,
  now: number,
): string {
  const firstLog = logs.reduce((min, l) => Math.min(min, l.ts), Number.POSITIVE_INFINITY)
  const historyDays = (now - firstLog) / 86400000
  if (!Number.isFinite(historyDays) || historyDays < 14) return 'collecting data'

  const cardsByItem = new Map<string, CardRow[]>()
  for (const c of cards) {
    if (c.orphaned) continue
    const list = cardsByItem.get(c.itemId) ?? []
    list.push(c)
    cardsByItem.set(c.itemId, list)
  }
  const unmasteredLexemes = store
    .lexemesByFreq()
    .filter((l) => lexemeKnowledge(cardsByItem.get(l.id) ?? []) < 1).length
  const unmasteredTopics = store.allGrammar().filter((t) => {
    const card = (cardsByItem.get(t.id) ?? []).find((c) => c.cardType === 'grammar')
    const topicLogs = logs.filter((l) => l.itemId === t.id && l.firstAttempt)
    return !topicMastered(card, topicLogs)
  }).length
  const remaining = unmasteredLexemes + unmasteredTopics
  if (remaining === 0) return 'you are there'

  const cutoff = now - 14 * 86400000
  const masteredEvents = new Set(
    logs
      .filter(
        (l) =>
          l.ts >= cutoff &&
          l.firstAttempt &&
          (l.stabilityAfter ?? 0) >= MASTERED_STABILITY &&
          (l.cardId.endsWith(':production') || l.cardId.endsWith(':grammar')),
      )
      .map((l) => l.itemId),
  ).size
  const perDay = masteredEvents / 14
  if (perDay <= 0) return '> 12 months'

  const months = remaining / perDay / 30
  if (months > 12) return '> 12 months'
  return `~ ${Math.max(1, Math.round(months))} month${Math.round(months) > 1 ? 's' : ''}`
}

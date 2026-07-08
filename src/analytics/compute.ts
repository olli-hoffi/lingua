import type { Band, PartOfSpeech } from '../content/types'
import type { ContentStore } from '../content/store'
import type { CardRow, CardType, DayStatRow, ExerciseType, ReviewLogRow } from '../db/schema'
import { dayKey } from '../lib/dates'

export interface AccuracyBucket {
  correct: number
  total: number
  accuracy: number
}

const bucketize = <K extends string>(
  entries: [K, boolean][],
): Partial<Record<K, AccuracyBucket>> => {
  const out: Partial<Record<K, AccuracyBucket>> = {}
  for (const [key, correct] of entries) {
    const bucket = (out[key] ??= { correct: 0, total: 0, accuracy: 0 })
    bucket.total += 1
    if (correct) bucket.correct += 1
  }
  for (const key of Object.keys(out) as K[]) {
    const bucket = out[key]!
    bucket.accuracy = bucket.total > 0 ? bucket.correct / bucket.total : 0
  }
  return out
}

const scored = (logs: ReviewLogRow[]) => logs.filter((l) => l.firstAttempt)
const cardTypeOf = (log: ReviewLogRow): CardType =>
  (log.cardId.split(':')[2] ?? 'recognition') as CardType

/** First-attempt accuracy per skill (card type). */
export function accuracyBySkill(logs: ReviewLogRow[]): Partial<Record<CardType, AccuracyBucket>> {
  return bucketize(scored(logs).map((l) => [cardTypeOf(l), l.correct]))
}

/** First-attempt accuracy per part of speech (lexeme items only). */
export function accuracyByPos(
  logs: ReviewLogRow[],
  store: ContentStore,
): Partial<Record<PartOfSpeech, AccuracyBucket>> {
  const entries: [PartOfSpeech, boolean][] = []
  for (const l of scored(logs)) {
    const lexeme = store.lexemeById(l.itemId)
    if (lexeme) entries.push([lexeme.pos, l.correct])
  }
  return bucketize(entries)
}

/** First-attempt accuracy per CEFR band of the item. */
export function accuracyByBand(
  logs: ReviewLogRow[],
  store: ContentStore,
): Partial<Record<Band, AccuracyBucket>> {
  const entries: [Band, boolean][] = []
  for (const l of scored(logs)) {
    const band = store.lexemeById(l.itemId)?.cefr ?? store.grammarById(l.itemId)?.cefr
    if (band) entries.push([band, l.correct])
  }
  return bucketize(entries)
}

/** First-attempt accuracy per grammar topic, most recent windowSize attempts. */
export function accuracyByTopic(
  logs: ReviewLogRow[],
  store: ContentStore,
  windowSize = 10,
): { topicId: string; title: string; bucket: AccuracyBucket }[] {
  const byTopic = new Map<string, ReviewLogRow[]>()
  for (const l of scored(logs)) {
    if (!store.grammarById(l.itemId)) continue
    const list = byTopic.get(l.itemId) ?? []
    list.push(l)
    byTopic.set(l.itemId, list)
  }
  return [...byTopic.entries()].map(([topicId, topicLogs]) => {
    const window = topicLogs.sort((a, b) => a.ts - b.ts).slice(-windowSize)
    const correct = window.filter((l) => l.correct).length
    return {
      topicId,
      title: store.grammarById(topicId)?.title ?? topicId,
      bucket: { correct, total: window.length, accuracy: correct / window.length },
    }
  })
}

/** Retention: correct share of scored review attempts in the trailing window, per band. */
export function retentionByBand(
  logs: ReviewLogRow[],
  store: ContentStore,
  now: number,
  windowDays = 30,
): Partial<Record<Band, AccuracyBucket>> {
  const cutoff = now - windowDays * 86400000
  const recent = scored(logs).filter((l) => l.ts >= cutoff && l.exerciseType !== 'presentation')
  return accuracyByBand(recent, store)
}

export interface WeakWord {
  itemId: string
  lemma: string
  translation: string
  reason: 'leech' | 'lapses' | 'fragile'
  lapses: number
  stability: number
}

/** Leeches, heavy lapsers, and fragile (low-stability) reviewed words. */
export function weakWords(cards: CardRow[], store: ContentStore, limit = 10): WeakWord[] {
  const rows: WeakWord[] = []
  const seen = new Set<string>()
  const sorted = [...cards]
    .filter((c) => !c.orphaned && c.itemKind === 'lexeme')
    .sort((a, b) => Number(b.leech) - Number(a.leech) || b.lapses - a.lapses || a.stability - b.stability)
  for (const card of sorted) {
    if (seen.has(card.itemId)) continue
    const reason = card.leech ? 'leech' : card.lapses >= 3 ? 'lapses' : card.reps >= 2 && card.stability < 3 ? 'fragile' : null
    if (!reason) continue
    const lexeme = store.lexemeById(card.itemId)
    if (!lexeme) continue
    seen.add(card.itemId)
    rows.push({
      itemId: card.itemId,
      lemma: lexeme.lemma,
      translation: lexeme.translations[0] ?? '',
      reason,
      lapses: card.lapses,
      stability: card.stability,
    })
    if (rows.length >= limit) break
  }
  return rows
}

/** Topics under the accuracy bar over their recent window. */
export function weakTopics(
  logs: ReviewLogRow[],
  store: ContentStore,
  bar = 0.7,
): { topicId: string; title: string; accuracy: number }[] {
  return accuracyByTopic(logs, store)
    .filter((t) => t.bucket.total >= 4 && t.bucket.accuracy < bar)
    .map((t) => ({ topicId: t.topicId, title: t.title, accuracy: t.bucket.accuracy }))
    .sort((a, b) => a.accuracy - b.accuracy)
}

export interface CalendarDay {
  day: string
  reviews: number
  newItems: number
  active: boolean
}

/** The trailing `days` local calendar days, oldest first. */
export function consistencyCalendar(
  dayStats: DayStatRow[],
  now: number,
  days = 70,
): CalendarDay[] {
  const byDay = new Map(dayStats.map((d) => [d.day, d]))
  const out: CalendarDay[] = []
  for (let i = days - 1; i >= 0; i--) {
    const day = dayKey(now - i * 86400000)
    const stat = byDay.get(day)
    out.push({
      day,
      reviews: stat?.reviews ?? 0,
      newItems: stat?.newItems ?? 0,
      active: (stat?.reviews ?? 0) > 0 || (stat?.newItems ?? 0) > 0,
    })
  }
  return out
}

/** Mean first-attempt response time per exercise type. */
export function responseTimes(
  logs: ReviewLogRow[],
): Partial<Record<ExerciseType, { meanMs: number; count: number }>> {
  const sums = new Map<ExerciseType, { total: number; count: number }>()
  for (const l of scored(logs)) {
    if (l.exerciseType === 'presentation') continue
    const cur = sums.get(l.exerciseType) ?? { total: 0, count: 0 }
    cur.total += l.responseMs
    cur.count += 1
    sums.set(l.exerciseType, cur)
  }
  const out: Partial<Record<ExerciseType, { meanMs: number; count: number }>> = {}
  for (const [type, { total, count }] of sums) {
    out[type] = { meanMs: Math.round(total / count), count }
  }
  return out
}

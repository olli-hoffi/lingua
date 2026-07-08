// The single write path for persistent state (guardrail 2): components read
// via useLiveQuery, but every mutation and every engine read goes through here.
import type { Lang } from '../content/types'
import { dayKey } from '../lib/dates'
import { db } from './db'
import type {
  CardRow,
  DayStatRow,
  ProfileRow,
  ReviewLogRow,
  SessionRow,
} from './schema'

const MAX_TS = Number.MAX_SAFE_INTEGER

// ---- profiles ---------------------------------------------------------------

export function getProfile(lang: Lang): Promise<ProfileRow | undefined> {
  return db.profiles.get(lang)
}

export async function putProfile(profile: ProfileRow): Promise<void> {
  await db.profiles.put(profile)
}

export function allProfiles(): Promise<ProfileRow[]> {
  return db.profiles.toArray()
}

// ---- cards ------------------------------------------------------------------

export function getCard(id: string): Promise<CardRow | undefined> {
  return db.cards.get(id)
}

export async function putCard(card: CardRow): Promise<void> {
  await db.cards.put(card)
}

export async function bulkPutCards(cards: CardRow[]): Promise<void> {
  await db.cards.bulkPut(cards)
}

/** Cards due at or before `now`, excluding suspended and orphaned ones. */
export async function dueCards(lang: Lang, now: number): Promise<CardRow[]> {
  const rows = await db.cards
    .where('[lang+due]')
    .between([lang, 0], [lang, now], true, true)
    .toArray()
  return rows.filter((c) => !c.suspended && !c.orphaned)
}

export function cardsForLang(lang: Lang): Promise<CardRow[]> {
  return db.cards.where('[lang+state]').between([lang, -1], [lang, 4]).toArray()
}

export function cardsForItem(lang: Lang, itemId: string): Promise<CardRow[]> {
  return db.cards.where('[lang+itemId]').equals([lang, itemId]).toArray()
}

export function cardsOfType(lang: Lang, cardType: CardRow['cardType']): Promise<CardRow[]> {
  return db.cards.where('[lang+cardType]').equals([lang, cardType]).toArray()
}

/** Lexeme ids that already have a recognition card (i.e. were introduced). */
export async function introducedLexemeIds(lang: Lang): Promise<Set<string>> {
  const rows = await cardsOfType(lang, 'recognition')
  return new Set(rows.map((c) => c.itemId))
}

// ---- review log ---------------------------------------------------------------

export async function addReviewLog(row: ReviewLogRow): Promise<void> {
  await db.reviewLog.add(row)
}

export function logsForLang(lang: Lang): Promise<ReviewLogRow[]> {
  return db.reviewLog.where('[lang+ts]').between([lang, 0], [lang, MAX_TS]).toArray()
}

export function logsForCard(cardId: string): Promise<ReviewLogRow[]> {
  return db.reviewLog.where('[cardId+ts]').between([cardId, 0], [cardId, MAX_TS]).toArray()
}

export function logsForSession(sessionId: string): Promise<ReviewLogRow[]> {
  return db.reviewLog.where('sessionId').equals(sessionId).toArray()
}

// ---- sessions -----------------------------------------------------------------

export async function getActiveSession(lang: Lang): Promise<SessionRow | undefined> {
  const active = await db.sessions.where('[lang+status]').equals([lang, 'active']).toArray()
  return active.sort((a, b) => b.startedAt - a.startedAt)[0]
}

export function getSession(id: string): Promise<SessionRow | undefined> {
  return db.sessions.get(id)
}

export async function putSession(session: SessionRow): Promise<void> {
  await db.sessions.put(session)
}

export function sessionCountForLang(lang: Lang): Promise<number> {
  return db.sessions.where('[lang+startedAt]').between([lang, 0], [lang, MAX_TS]).count()
}

/** Sessions started on the given local day (used to vary the session seed). */
export async function sessionsForDay(lang: Lang, day: string): Promise<number> {
  const rows = await db.sessions.where('[lang+startedAt]').between([lang, 0], [lang, MAX_TS]).toArray()
  return rows.filter((s) => dayKey(s.startedAt) === day).length
}

// ---- day stats ------------------------------------------------------------------

export function getDayStat(lang: Lang, day: string): Promise<DayStatRow | undefined> {
  return db.dayStats.get([lang, day])
}

export function dayStatsForLang(lang: Lang): Promise<DayStatRow[]> {
  return db.dayStats.where('[lang+day]').between([lang, ''], [lang, '￿']).toArray()
}

/** Accumulates a delta into the per-day rollup row. */
export async function bumpDayStats(
  lang: Lang,
  day: string,
  delta: Partial<Omit<DayStatRow, 'lang' | 'day'>>,
): Promise<void> {
  await db.transaction('rw', db.dayStats, async () => {
    const cur = (await db.dayStats.get([lang, day])) ?? {
      lang,
      day,
      reviews: 0,
      newItems: 0,
      correct: 0,
      timeMs: 0,
    }
    await db.dayStats.put({
      ...cur,
      reviews: cur.reviews + (delta.reviews ?? 0),
      newItems: cur.newItems + (delta.newItems ?? 0),
      correct: cur.correct + (delta.correct ?? 0),
      timeMs: cur.timeMs + (delta.timeMs ?? 0),
    })
  })
}

// ---- settings --------------------------------------------------------------------

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const row = await db.settings.get(key)
  return row?.value as T | undefined
}

export async function putSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value })
}

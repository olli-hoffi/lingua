import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import type { CardRow } from './schema'
import {
  addReviewLog,
  bumpDayStats,
  bulkPutCards,
  dueCards,
  getActiveSession,
  getDayStat,
  getProfile,
  getSetting,
  introducedLexemeIds,
  logsForCard,
  putProfile,
  putSession,
  putSetting,
} from './repo'

const card = (overrides: Partial<CardRow>): CardRow => ({
  id: 'fr:fr-lex-00001:recognition',
  lang: 'fr',
  itemId: 'fr-lex-00001',
  itemKind: 'lexeme',
  cardType: 'recognition',
  due: 1000,
  stability: 0,
  difficulty: 5,
  reps: 0,
  lapses: 0,
  state: 0,
  scheduledDays: 0,
  elapsedDays: 0,
  suspended: false,
  leech: false,
  orphaned: false,
  createdAt: 0,
  ...overrides,
})

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('repo', () => {
  it('round-trips profiles', async () => {
    await putProfile({
      lang: 'fr',
      startingLevel: 'beginner',
      intensity: 'serious',
      createdAt: 1,
      streakCount: 0,
      streakLastDay: '',
    })
    expect((await getProfile('fr'))?.intensity).toBe('serious')
    expect(await getProfile('af')).toBeUndefined()
  })

  it('dueCards respects the [lang+due] bounds and skips suspended/orphaned', async () => {
    await bulkPutCards([
      card({ id: 'a', due: 500 }),
      card({ id: 'b', due: 1500 }),
      card({ id: 'c', due: 800, suspended: true }),
      card({ id: 'd', due: 700, orphaned: true }),
      card({ id: 'e', due: 600, lang: 'af', itemId: 'af-lex-00001' }),
    ])
    const due = await dueCards('fr', 1000)
    expect(due.map((c) => c.id)).toEqual(['a'])
  })

  it('introducedLexemeIds collects recognition card items', async () => {
    await bulkPutCards([
      card({ id: 'a', itemId: 'fr-lex-00001' }),
      card({ id: 'b', itemId: 'fr-lex-00002', cardType: 'production' }),
    ])
    expect(await introducedLexemeIds('fr')).toEqual(new Set(['fr-lex-00001']))
  })

  it('bumpDayStats accumulates deltas', async () => {
    await bumpDayStats('fr', '2026-07-05', { reviews: 3, correct: 2, timeMs: 30000 })
    await bumpDayStats('fr', '2026-07-05', { reviews: 2, newItems: 4, timeMs: 10000 })
    expect(await getDayStat('fr', '2026-07-05')).toEqual({
      lang: 'fr',
      day: '2026-07-05',
      reviews: 5,
      newItems: 4,
      correct: 2,
      timeMs: 40000,
    })
  })

  it('review log appends and indexes by card', async () => {
    await addReviewLog({
      lang: 'fr',
      cardId: 'a',
      itemId: 'fr-lex-00001',
      sessionId: 's1',
      ts: 100,
      exerciseType: 'mc',
      correct: true,
      responseMs: 4000,
      rating: 3,
      firstAttempt: true,
    })
    await addReviewLog({
      lang: 'fr',
      cardId: 'a',
      itemId: 'fr-lex-00001',
      sessionId: 's1',
      ts: 200,
      exerciseType: 'mc',
      correct: false,
      responseMs: 9000,
      rating: 0,
      firstAttempt: false,
    })
    const logs = await logsForCard('a')
    expect(logs).toHaveLength(2)
    expect(logs.map((l) => l.ts)).toEqual([100, 200])
  })

  it('getActiveSession returns the newest active session', async () => {
    const base = {
      lang: 'fr' as const,
      status: 'active' as const,
      seed: 1,
      queue: [],
      cursor: 0,
      plannedMin: 25,
    }
    await putSession({ ...base, id: 's1', startedAt: 100 })
    await putSession({ ...base, id: 's2', startedAt: 200 })
    await putSession({ ...base, id: 's3', startedAt: 300, status: 'done' })
    expect((await getActiveSession('fr'))?.id).toBe('s2')
  })

  it('settings store arbitrary values', async () => {
    await putSetting('activeLang', 'af')
    expect(await getSetting<string>('activeLang')).toBe('af')
    expect(await getSetting('missing')).toBeUndefined()
  })
})

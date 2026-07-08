import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { exportData, importData, validateExportFile, type ExportFile } from './exportImport'
import { addReviewLog, bulkPutCards, bumpDayStats, putProfile, putSession, putSetting } from './repo'
import type { CardRow } from './schema'

const NOW = new Date(2026, 6, 5, 12, 0).getTime()

const card = (id: string): CardRow => ({
  id,
  lang: 'fr',
  itemId: 'fr-lex-00001',
  itemKind: 'lexeme',
  cardType: 'recognition',
  due: NOW,
  stability: 4,
  difficulty: 5,
  reps: 1,
  lapses: 0,
  state: 2,
  scheduledDays: 4,
  elapsedDays: 0,
  suspended: false,
  leech: false,
  orphaned: false,
  createdAt: NOW,
})

beforeEach(async () => {
  await db.delete()
  await db.open()
})

async function seed() {
  await bulkPutCards([card('a'), card('b')])
  await putProfile({
    lang: 'fr',
    startingLevel: 'beginner',
    intensity: 'serious',
    createdAt: NOW,
    streakCount: 4,
    streakLastDay: '2026-07-05',
  })
  await addReviewLog({
    lang: 'fr',
    cardId: 'a',
    itemId: 'fr-lex-00001',
    sessionId: 's1',
    ts: NOW,
    exerciseType: 'mc',
    correct: true,
    responseMs: 4000,
    rating: 3,
    firstAttempt: true,
  })
  await putSession({
    id: 's1',
    lang: 'fr',
    startedAt: NOW,
    status: 'done',
    seed: 7,
    queue: [],
    cursor: 0,
    plannedMin: 25,
    completedAt: NOW,
  })
  await bumpDayStats('fr', '2026-07-05', { reviews: 1, correct: 1, timeMs: 4000 })
  await putSetting('activeLang', 'fr')
}

describe('export / import roundtrip', () => {
  it('export -> wipe -> import restores every table exactly', async () => {
    await seed()
    const snapshot = await exportData(NOW)
    expect(snapshot.formatVersion).toBe(1)
    expect(snapshot.tables.cards).toHaveLength(2)
    expect(snapshot.tables.reviewLog).toHaveLength(1)

    await db.delete()
    await db.open()
    expect(await db.cards.count()).toBe(0)

    await importData(snapshot)
    const restored = await exportData(NOW)
    expect(restored.tables).toEqual(snapshot.tables)
  })

  it('import full-replaces instead of merging', async () => {
    await seed()
    const snapshot = await exportData(NOW)
    await bulkPutCards([card('c')])
    expect(await db.cards.count()).toBe(3)
    await importData(snapshot)
    expect(await db.cards.count()).toBe(2)
    expect(await db.cards.get('c')).toBeUndefined()
  })

  it('rejects wrong formatVersion and malformed files', async () => {
    expect(validateExportFile({ formatVersion: 2, tables: {} })).toBe(false)
    expect(validateExportFile({})).toBe(false)
    expect(validateExportFile(null)).toBe(false)
    await expect(
      importData({ formatVersion: 2 } as unknown as ExportFile),
    ).rejects.toThrow(/formatVersion|export file/)
    const valid = await exportData(NOW)
    expect(validateExportFile(valid)).toBe(true)
  })
})

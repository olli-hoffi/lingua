import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { GrammarTopic } from '../content/types'
import { db } from '../db/db'
import { bulkPutCards, cardsForLang } from '../db/repo'
import type { CardRow, ReviewLogRow } from '../db/schema'
import { runLadder } from './ladder'
import { lexemeKnowledge, topicMastered, topicUnlocked } from './mastery'

const NOW = new Date(2026, 6, 5, 9, 0).getTime()

const card = (overrides: Partial<CardRow>): CardRow => ({
  id: `fr:${overrides.itemId ?? 'fr-lex-00001'}:${overrides.cardType ?? 'recognition'}`,
  lang: 'fr',
  itemId: 'fr-lex-00001',
  itemKind: 'lexeme',
  cardType: 'recognition',
  due: NOW,
  stability: 0,
  difficulty: 5,
  reps: 1,
  lapses: 0,
  state: 2,
  scheduledDays: 1,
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

describe('runLadder', () => {
  it('promotes recognition (Review, stability >= 4) to production, once', async () => {
    await bulkPutCards([card({ itemId: 'fr-lex-00001', stability: 5 })])
    expect(await runLadder('fr', 10, true, NOW)).toBe(1)
    const cards = await cardsForLang('fr')
    expect(cards.map((c) => c.id).sort()).toEqual([
      'fr:fr-lex-00001:production',
      'fr:fr-lex-00001:recognition',
    ])
    // idempotent: a second run creates nothing
    expect(await runLadder('fr', 10, true, NOW)).toBe(0)
  })

  it('does not promote below the stability threshold or outside Review state', async () => {
    await bulkPutCards([
      card({ itemId: 'fr-lex-00001', stability: 3.9 }),
      card({ itemId: 'fr-lex-00002', stability: 6, state: 0 }),
      card({ itemId: 'fr-lex-00003', stability: 6, suspended: true }),
      card({ itemId: 'fr-lex-00004', stability: 6, orphaned: true }),
    ])
    expect(await runLadder('fr', 10, true, NOW)).toBe(0)
  })

  it('caps promotions at maxPromotions', async () => {
    await bulkPutCards([
      card({ itemId: 'fr-lex-00001', stability: 5 }),
      card({ itemId: 'fr-lex-00002', stability: 5 }),
      card({ itemId: 'fr-lex-00003', stability: 5 }),
    ])
    expect(await runLadder('fr', 2, true, NOW)).toBe(2)
    expect(await runLadder('fr', 0, true, NOW)).toBe(0)
  })

  it('promotes production (stability >= 7) to listening only when TTS exists', async () => {
    await bulkPutCards([
      card({ itemId: 'fr-lex-00001', cardType: 'production', stability: 8 }),
      card({ itemId: 'fr-lex-00002', cardType: 'production', stability: 6 }),
    ])
    expect(await runLadder('fr', 10, false, NOW)).toBe(0)
    expect(await runLadder('fr', 10, true, NOW)).toBe(1)
    const ids = (await cardsForLang('fr')).map((c) => c.id)
    expect(ids).toContain('fr:fr-lex-00001:listening')
    expect(ids).not.toContain('fr:fr-lex-00002:listening')
  })
})

describe('mastery', () => {
  it('maps lexeme knowledge to 0 / 0.25 / 0.5 / 1', () => {
    expect(lexemeKnowledge([])).toBe(0)
    expect(lexemeKnowledge([card({ stability: 2 })])).toBe(0.25)
    expect(lexemeKnowledge([card({ stability: 8 })])).toBe(0.5)
    expect(
      lexemeKnowledge([
        card({ stability: 8 }),
        card({ cardType: 'production', stability: 22 }),
      ]),
    ).toBe(1)
    // production mastery outranks recognition stability
    expect(
      lexemeKnowledge([
        card({ stability: 2 }),
        card({ cardType: 'production', stability: 25 }),
      ]),
    ).toBe(1)
  })

  const topic: GrammarTopic = {
    id: 'fr-gram-negation',
    lang: 'fr',
    cefr: 'a1',
    title: 'Negation',
    explanationMd: 'x',
    patterns: [],
    prereqIds: ['fr-gram-er-verbs', 'fr-gram-articles'],
    examples: [{ text: 'x', translation: 'x' }],
    exercises: [],
  }

  it('unlocks a topic only when all prereq cards have stability >= 7', () => {
    const cards = new Map<string, CardRow>([
      ['fr-gram-er-verbs', card({ itemId: 'fr-gram-er-verbs', cardType: 'grammar', stability: 8 })],
      ['fr-gram-articles', card({ itemId: 'fr-gram-articles', cardType: 'grammar', stability: 6 })],
    ])
    expect(topicUnlocked(topic, cards)).toBe(false)
    cards.set('fr-gram-articles', card({ itemId: 'fr-gram-articles', cardType: 'grammar', stability: 7 }))
    expect(topicUnlocked(topic, cards)).toBe(true)
    expect(topicUnlocked({ ...topic, prereqIds: [] }, new Map())).toBe(true)
    expect(topicUnlocked(topic, new Map())).toBe(false)
  })

  const log = (correct: boolean, ts: number): ReviewLogRow => ({
    lang: 'fr',
    cardId: 'fr:fr-gram-negation:grammar',
    itemId: 'fr-gram-negation',
    sessionId: 's',
    ts,
    exerciseType: 'mc',
    correct,
    responseMs: 5000,
    rating: correct ? 3 : 1,
    firstAttempt: true,
  })

  it('topicMastered needs stability >= 21 AND >= 80% over the last 10', () => {
    const strong = card({ itemId: 'fr-gram-negation', cardType: 'grammar', stability: 22 })
    const tenGood = Array.from({ length: 10 }, (_, i) => log(true, i))
    const eightOfTen = [...Array.from({ length: 8 }, (_, i) => log(true, i)), log(false, 8), log(false, 9)]
    const sevenOfTen = [...Array.from({ length: 7 }, (_, i) => log(true, i)), log(false, 7), log(false, 8), log(false, 9)]

    expect(topicMastered(strong, tenGood)).toBe(true)
    expect(topicMastered(strong, eightOfTen)).toBe(true) // exactly 80%
    expect(topicMastered(strong, sevenOfTen)).toBe(false)
    expect(topicMastered(strong, tenGood.slice(0, 9))).toBe(false) // window not full
    expect(topicMastered(card({ cardType: 'grammar', stability: 20 }), tenGood)).toBe(false)
    expect(topicMastered(undefined, tenGood)).toBe(false)
    // only the most recent 10 count
    const oldFailures = [
      ...Array.from({ length: 5 }, (_, i) => log(false, i)),
      ...Array.from({ length: 10 }, (_, i) => log(true, 100 + i)),
    ]
    expect(topicMastered(strong, oldFailures)).toBe(true)
  })
})

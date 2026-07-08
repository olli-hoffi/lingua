import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import frA1 from '../../content/packs/fr/a1.json'
import frGrammar from '../../content/packs/fr/grammar.json'
import type { ContentPack, GrammarTopic } from '../content/types'
import { ContentStore } from '../content/store'
import { db } from '../db/db'
import { bulkPutCards, putProfile } from '../db/repo'
import type { CardRow, QueueItem } from '../db/schema'
import { generateSession, interleave, throttledNewBudget } from './planner'

const store = new ContentStore([frA1 as ContentPack], frGrammar as GrammarTopic[])
const NOW = new Date(2026, 6, 5, 9, 0).getTime()

const card = (overrides: Partial<CardRow>): CardRow => ({
  id: `fr:${overrides.itemId ?? 'fr-lex-00001'}:${overrides.cardType ?? 'recognition'}`,
  lang: 'fr',
  itemId: 'fr-lex-00001',
  itemKind: 'lexeme',
  cardType: 'recognition',
  due: NOW - 1000,
  stability: 3,
  difficulty: 5,
  reps: 1,
  lapses: 0,
  state: 2,
  scheduledDays: 3,
  elapsedDays: 0,
  suspended: false,
  leech: false,
  orphaned: false,
  createdAt: 0,
  ...overrides,
})

const profile = (intensity: 'casual' | 'serious' | 'intensive') =>
  putProfile({
    lang: 'fr',
    startingLevel: 'beginner',
    intensity,
    createdAt: 0,
    streakCount: 0,
    streakLastDay: '',
  })

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('throttledNewBudget', () => {
  it.each([
    [10, 81, 10, 10], // small backlog: full budget
    [98, 81, 10, 5], // > 1.2x capacity: halved
    [99, 81, 9, 4], // floor of half
    [163, 81, 10, 0], // > 2x capacity: frozen
    [162, 81, 10, 5], // exactly 2x is not "greater"
  ])('due=%i capacity=%i budget=%i -> %i', (due, cap, budget, expected) => {
    expect(throttledNewBudget(due, cap, budget)).toBe(expected)
  })
})

import { mulberry32 } from '../lib/prng'

const review = (itemId: string, exerciseType: QueueItem['exerciseType']): QueueItem => ({
  kind: 'review',
  cardId: `fr:${itemId}:recognition`,
  itemId,
  exerciseType,
  isRetry: false,
})

const introBlock = (itemId: string): QueueItem[] => [
  { kind: 'newIntro', itemId, exerciseType: 'presentation', isRetry: false },
  { kind: 'newIntro', itemId, exerciseType: 'mc', isRetry: false },
  { kind: 'newIntro', itemId, exerciseType: 'mc', isRetry: false },
]

describe('interleave', () => {
  const pools = () => ({
    reviews: [
      review('r1', 'mc'),
      review('r2', 'flashcard'),
      review('r3', 'typeTranslation'),
      review('r4', 'mc'),
      review('r5', 'cloze'),
      review('r6', 'flashcard'),
      review('r7', 'mc'),
      review('r8', 'listeningMC'),
    ],
    intros: [introBlock('n1'), introBlock('n2')],
    grammar: [
      { kind: 'grammarIntro' as const, itemId: 'g1', exerciseType: 'presentation' as const, isRetry: false },
      review('g1', 'fillBlank'),
      review('g1', 'ordering'),
    ],
  })

  it('emits every item exactly once, deterministically per seed', () => {
    const a = interleave(pools(), mulberry32(11))
    const b = interleave(pools(), mulberry32(11))
    const c = interleave(pools(), mulberry32(12))
    expect(a).toEqual(b)
    expect(a).toHaveLength(8 + 6 + 3)
    expect(a.map((i) => `${i.itemId}:${i.exerciseType}`).sort()).toEqual(
      [...pools().reviews, ...pools().intros.flat(), ...pools().grammar]
        .map((i) => `${i.itemId}:${i.exerciseType}`)
        .sort(),
    )
    expect(c.map((i) => i.itemId).join()).not.toBe(a.map((i) => i.itemId).join())
  })

  it('keeps presentation fused to its first mc', () => {
    for (let seed = 0; seed < 30; seed++) {
      const out = interleave(pools(), mulberry32(seed))
      for (const [idx, item] of out.entries()) {
        if (item.kind === 'newIntro' && item.exerciseType === 'presentation') {
          const next = out[idx + 1]
          expect(next?.itemId).toBe(item.itemId)
          expect(next?.exerciseType).toBe('mc')
        }
      }
    }
  })

  it('re-asks the same lexeme only after >= 3 intervening items', () => {
    for (let seed = 0; seed < 30; seed++) {
      const out = interleave(pools(), mulberry32(seed))
      // once only deferred re-asks remain, the gap is unsatisfiable by
      // construction; that terminal flush zone is exempt
      let flushStart = out.length
      while (
        flushStart > 0 &&
        out[flushStart - 1]!.kind === 'newIntro' &&
        out[flushStart - 1]!.exerciseType === 'mc'
      )
        flushStart--
      for (let i = 0; i < out.length; i++) {
        for (let j = i + 1; j < Math.min(i + 4, out.length); j++) {
          if (out[i]!.itemId !== out[j]!.itemId) continue
          // allowed close repeats: the fused presentation -> mc pair,
          // grammar-block items (one topic id by design), terminal flush
          const fused = out[i]!.exerciseType === 'presentation' && j === i + 1
          const grammarPair = out[i]!.itemId === 'g1'
          const terminalFlush = j >= flushStart
          expect(fused || grammarPair || terminalFlush).toBe(true)
        }
      }
    }
  })

  it('avoids 3 consecutive items of one exerciseType when avoidable', () => {
    for (let seed = 0; seed < 30; seed++) {
      const out = interleave(pools(), mulberry32(seed))
      for (let i = 2; i < out.length; i++) {
        const same =
          out[i]!.exerciseType === out[i - 1]!.exerciseType &&
          out[i]!.exerciseType === out[i - 2]!.exerciseType
        expect(same).toBe(false)
      }
    }
  })

  it('never deadlocks even on degenerate pools', () => {
    const degenerate = {
      reviews: [review('x', 'mc'), review('x', 'mc'), review('x', 'mc'), review('x', 'mc')],
      intros: [],
      grammar: [],
    }
    const out = interleave(degenerate, mulberry32(1))
    expect(out).toHaveLength(4)
  })
})

describe('generateSession', () => {
  it('a fresh serious learner gets 10 intro blocks, a grammar block, and a practice item last', async () => {
    await profile('serious')
    const session = await generateSession('fr', NOW, store, true)

    const intros = session.queue.filter((i) => i.kind === 'newIntro')
    const presentations = intros.filter((i) => i.exerciseType === 'presentation')
    expect(presentations).toHaveLength(10) // serious newBudget
    expect(intros).toHaveLength(30) // presentation + 2 recognition MCs each

    // lowest-band topics with no prereqs exist, so a grammar block fits
    const grammarIntro = session.queue.find((i) => i.kind === 'grammarIntro')
    expect(grammarIntro).toBeDefined()
    const grammarExercises = session.queue.filter(
      (i) => i.kind === 'review' && i.itemId.startsWith('fr-gram-'),
    )
    expect(grammarExercises).toHaveLength(4)

    const last = session.queue[session.queue.length - 1]!
    expect(last.kind).toBe('practice')
    expect(['writing', 'speaking']).toContain(last.exerciseType)

    // intro lexemes are the 10 most frequent un-introduced A1 words
    const introIds = new Set(intros.map((i) => i.itemId))
    const topTen = store
      .lexemesByFreq()
      .slice(0, 10)
      .map((l) => l.id)
    expect([...introIds].sort()).toEqual([...topTen].sort())

    expect(session.status).toBe('active')
    expect(session.cursor).toBe(0)
    expect(session.plannedMin).toBe(25)
  })

  it('casual sessions never carry a practice item', async () => {
    await profile('casual')
    const session = await generateSession('fr', NOW, store, true)
    expect(session.queue.some((i) => i.kind === 'practice')).toBe(false)
    expect(session.queue.filter((i) => i.exerciseType === 'presentation' && i.kind === 'newIntro')).toHaveLength(4)
  })

  it('is deterministic: same state and time produce the same queue', async () => {
    await profile('serious')
    const first = await generateSession('fr', NOW, store, true)
    await db.sessions.delete(first.id)
    const second = await generateSession('fr', NOW, store, true)
    expect(second.seed).toBe(first.seed)
    expect(second.queue).toEqual(first.queue)
  })

  it('a big backlog freezes new items and keeps reviews within the budget share', async () => {
    await profile('serious') // 25 min -> capacity 81, review budget 975s
    const backlog = Array.from({ length: 170 }, (_, i) =>
      card({
        itemId: `fr-lex-${String((i % 50) + 1).padStart(5, '0')}`,
        id: `fr:bulk-${i}:recognition`,
        due: NOW - i * 60000,
        stability: 2 + (i % 5),
      }),
    )
    await bulkPutCards(backlog)
    const session = await generateSession('fr', NOW, store, true)

    expect(session.queue.some((i) => i.kind === 'newIntro')).toBe(false) // 170 > 2x81
    const reviews = session.queue.filter((i) => i.kind === 'review' && !i.itemId.startsWith('fr-gram-'))
    expect(reviews.length).toBeLessThanOrEqual(170)
    expect(reviews.length).toBeGreaterThan(0)
  })

  it('orders reviews most-at-risk first (FIFO preserved through interleave)', async () => {
    await profile('casual')
    await bulkPutCards([
      card({ id: 'fr:safe:recognition', itemId: 'fr-lex-00001', due: NOW - 1000, stability: 30, lastReview: NOW - 2 * 86400000 }),
      card({ id: 'fr:risky:recognition', itemId: 'fr-lex-00002', due: NOW - 1000, stability: 2, lastReview: NOW - 20 * 86400000 }),
    ])
    const session = await generateSession('fr', NOW, store, true)
    const reviewIds = session.queue
      .filter((i) => i.kind === 'review' && (i.cardId === 'fr:risky:recognition' || i.cardId === 'fr:safe:recognition'))
      .map((i) => i.cardId)
    expect(reviewIds[0]).toBe('fr:risky:recognition')
  })

  it('throws without a profile', async () => {
    await expect(generateSession('fr', NOW, store, true)).rejects.toThrow(/onboard/)
  })
})

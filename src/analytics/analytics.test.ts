import { describe, expect, it } from 'vitest'
import frA1 from '../../content/packs/fr/a1.json'
import frGrammar from '../../content/packs/fr/grammar.json'
import type { ContentPack, GrammarTopic } from '../content/types'
import { ContentStore } from '../content/store'
import type { CardRow, DayStatRow, ReviewLogRow } from '../db/schema'
import {
  accuracyByBand,
  accuracyByPos,
  accuracyBySkill,
  consistencyCalendar,
  responseTimes,
  weakTopics,
  weakWords,
} from './compute'
import { estimateCefr } from './cefrEstimate'
import { nextBestAction } from './nextActions'

const store = new ContentStore([frA1 as ContentPack], frGrammar as GrammarTopic[])
const NOW = new Date(2026, 6, 5, 12, 0).getTime()
const DAY = 86400000

let logSeq = 0
const log = (overrides: Partial<ReviewLogRow>): ReviewLogRow => ({
  id: ++logSeq,
  lang: 'fr',
  cardId: 'fr:fr-lex-00034:recognition',
  itemId: 'fr-lex-00034',
  sessionId: 's1',
  ts: NOW - DAY,
  exerciseType: 'mc',
  correct: true,
  responseMs: 4000,
  rating: 3,
  firstAttempt: true,
  ...overrides,
})

const card = (overrides: Partial<CardRow>): CardRow => ({
  id: `fr:${overrides.itemId ?? 'fr-lex-00034'}:${overrides.cardType ?? 'recognition'}`,
  lang: 'fr',
  itemId: 'fr-lex-00034',
  itemKind: 'lexeme',
  cardType: 'recognition',
  due: NOW,
  stability: 10,
  difficulty: 5,
  reps: 3,
  lapses: 0,
  state: 2,
  scheduledDays: 10,
  elapsedDays: 0,
  suspended: false,
  leech: false,
  orphaned: false,
  createdAt: 0,
  ...overrides,
})

describe('compute aggregations', () => {
  const logs = [
    log({}),
    log({ correct: false }),
    log({ cardId: 'fr:fr-lex-00034:production', exerciseType: 'typeTranslation', responseMs: 12000 }),
    log({ itemId: 'fr-lex-00020', cardId: 'fr:fr-lex-00020:recognition' }), // verb parler
    log({ firstAttempt: false, rating: 0, correct: false }), // retry: excluded everywhere
    log({ itemId: 'fr-gram-negation', cardId: 'fr:fr-gram-negation:grammar', exerciseType: 'fillBlank', correct: false }),
  ]

  it('accuracyBySkill splits by card type on first attempts only', () => {
    const by = accuracyBySkill(logs)
    expect(by.recognition).toEqual({ correct: 2, total: 3, accuracy: 2 / 3 })
    expect(by.production).toEqual({ correct: 1, total: 1, accuracy: 1 })
    expect(by.grammar).toEqual({ correct: 0, total: 1, accuracy: 0 })
  })

  it('accuracyByPos maps items through the content store', () => {
    const by = accuracyByPos(logs, store)
    expect(by.noun?.total).toBe(3) // chien recognition x2 + production
    expect(by.verb?.total).toBe(1)
  })

  it('accuracyByBand covers lexemes and grammar items', () => {
    const by = accuracyByBand(logs, store)
    expect(by.a1?.total).toBe(5)
    expect(by.a1?.correct).toBe(3)
  })

  it('weakWords surfaces leeches, lapsers and fragile cards once per lexeme', () => {
    const cards = [
      card({ itemId: 'fr-lex-00034', leech: true }),
      card({ itemId: 'fr-lex-00034', cardType: 'production', lapses: 4 }),
      card({ itemId: 'fr-lex-00020', lapses: 3 }),
      card({ itemId: 'fr-lex-00001', stability: 1, reps: 2 }),
      card({ itemId: 'fr-lex-00002', stability: 50 }), // healthy
    ]
    const weak = weakWords(cards, store)
    expect(weak.map((w) => w.itemId)).toEqual(['fr-lex-00034', 'fr-lex-00020', 'fr-lex-00001'])
    expect(weak[0]!.reason).toBe('leech')
    expect(weak[1]!.reason).toBe('lapses')
    expect(weak[2]!.reason).toBe('fragile')
  })

  it('weakTopics flags low-accuracy topics with enough data', () => {
    const topicLogs = [
      ...Array.from({ length: 4 }, (_, i) =>
        log({ itemId: 'fr-gram-negation', cardId: 'fr:fr-gram-negation:grammar', correct: i === 0, ts: NOW - i * 1000 }),
      ),
      ...Array.from({ length: 3 }, (_, i) =>
        log({ itemId: 'fr-gram-articles', cardId: 'fr:fr-gram-articles:grammar', correct: false, ts: NOW - i * 1000 }),
      ),
    ]
    const weak = weakTopics(topicLogs, store)
    expect(weak.map((t) => t.topicId)).toEqual(['fr-gram-negation']) // articles: too little data
  })

  it('consistencyCalendar returns a dense trailing window', () => {
    const stats: DayStatRow[] = [
      { lang: 'fr', day: dayOf(NOW), reviews: 5, newItems: 2, correct: 4, timeMs: 60000 },
      { lang: 'fr', day: dayOf(NOW - 2 * DAY), reviews: 3, newItems: 0, correct: 3, timeMs: 30000 },
    ]
    const cal = consistencyCalendar(stats, NOW, 7)
    expect(cal).toHaveLength(7)
    expect(cal[6]).toMatchObject({ reviews: 5, active: true })
    expect(cal[5]).toMatchObject({ reviews: 0, active: false })
    expect(cal[4]).toMatchObject({ reviews: 3, active: true })
  })

  it('responseTimes averages per exercise type', () => {
    const times = responseTimes(logs)
    expect(times.mc?.count).toBe(3)
    expect(times.typeTranslation).toEqual({ meanMs: 12000, count: 1 })
  })
})

describe('estimateCefr', () => {
  it('reports A0 and low progress for a fresh learner', () => {
    const est = estimateCefr([], [], store, NOW)
    expect(est.level).toBe('A0')
    expect(est.nextBand).toBe('A1')
    expect(est.pctToNext).toBeLessThan(40) // grammar-share only, no vocab
    expect(est.pathToB2).toBe('collecting data')
  })

  it('earns A1 when vocab and grammar are mastered', () => {
    // every a1 lexeme mastered (production stability >= 21), every topic mastered
    const cards: CardRow[] = []
    for (const lex of store.lexemesByFreq()) {
      cards.push(card({ itemId: lex.id, cardType: 'recognition', stability: 30 }))
      cards.push(card({ itemId: lex.id, cardType: 'production', stability: 30 }))
    }
    const logs: ReviewLogRow[] = []
    for (const topic of store.allGrammar()) {
      cards.push(card({ itemId: topic.id, cardType: 'grammar', itemKind: 'grammar', stability: 30 }))
      for (let i = 0; i < 10; i++) {
        logs.push(
          log({ itemId: topic.id, cardId: `fr:${topic.id}:grammar`, ts: NOW - 20 * DAY + i * 1000 }),
        )
      }
    }
    const est = estimateCefr(cards, logs, store, NOW)
    expect(est.bandScores.a1).toBeGreaterThanOrEqual(0.8)
    expect(est.level).toBe('A1')
    expect(est.nextBand).toBe('A2')
    expect(est.pathToB2).not.toBe('collecting data')
  })

  it('folds accuracy weight into vocab under 30 band reviews', () => {
    const cards = [card({ itemId: 'fr-lex-00034', stability: 30 })]
    const fewLogs = [log({})]
    const est = estimateCefr(cards, fewLogs, store, NOW)
    // one a1 lexeme at 0.5 knowledge; folded weights: 0.65*vocab + 0.35*0
    const a1Count = store.lexemesByFreq().filter((l) => l.cefr === 'a1').length
    expect(est.bandScores.a1).toBeCloseTo(0.65 * (0.5 / a1Count), 5)
  })
})

describe('nextBestAction', () => {
  const base = { dueCount: 5, reviewCapacity: 80, leechCount: 0, sessionsToday: 0, streakCount: 3 }
  it('prioritizes backlog, then leeches, then weak topics, then the daily session', () => {
    expect(nextBestAction({ ...base, dueCount: 120 }).title).toMatch(/backlog/i)
    expect(nextBestAction({ ...base, leechCount: 6 }).title).toMatch(/stubborn/i)
    expect(nextBestAction({ ...base, weakTopicTitle: 'Negation' }).title).toBe('Drill Negation')
    expect(nextBestAction(base).title).toMatch(/today's session/i)
    expect(nextBestAction({ ...base, sessionsToday: 1 }).title).toMatch(/more words/i)
  })
})

function dayOf(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

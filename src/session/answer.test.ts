import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import frA1 from '../../content/packs/fr/a1.json'
import frGrammar from '../../content/packs/fr/grammar.json'
import type { ContentPack, GrammarTopic } from '../content/types'
import { ContentStore } from '../content/store'
import { db, LinguaDB } from '../db/db'
import {
  bulkPutCards,
  getCard,
  getDayStat,
  getProfile,
  logsForSession,
  putProfile,
  putSession,
} from '../db/repo'
import type { CardRow, QueueItem, SessionRow } from '../db/schema'
import { dayKey } from '../lib/dates'
import { assembleExercise } from './assemble'
import { answerCurrent, finishSession, resumableSession, type AnswerPayload } from './answer'
import { generateSession } from './planner'

const store = new ContentStore([frA1 as ContentPack], frGrammar as GrammarTopic[])
const NOW = new Date(2026, 6, 5, 9, 0).getTime()
const DAY = 24 * 60 * 60 * 1000

const onboard = () =>
  putProfile({
    lang: 'fr',
    startingLevel: 'beginner',
    intensity: 'casual',
    createdAt: NOW,
    streakCount: 0,
    streakLastDay: '',
  })

const reviewCard = (itemId: string): CardRow => ({
  id: `fr:${itemId}:recognition`,
  lang: 'fr',
  itemId,
  itemKind: 'lexeme',
  cardType: 'recognition',
  due: NOW - 1000,
  stability: 5,
  difficulty: 5,
  reps: 2,
  lapses: 0,
  state: 2,
  lastReview: NOW - 5 * DAY,
  scheduledDays: 5,
  elapsedDays: 5,
  suspended: false,
  leech: false,
  orphaned: false,
  createdAt: NOW - 30 * DAY,
})

const mcItem = (itemId: string, isRetry = false): QueueItem => ({
  kind: 'review',
  cardId: `fr:${itemId}:recognition`,
  itemId,
  exerciseType: 'mc',
  isRetry,
})

const makeSession = async (queue: QueueItem[]): Promise<SessionRow> => {
  const session: SessionRow = {
    id: 'fr-test-0',
    lang: 'fr',
    startedAt: NOW,
    status: 'active',
    seed: 42,
    queue,
    cursor: 0,
    plannedMin: 10,
  }
  await putSession(session)
  return session
}

/** Builds the payload that answers the current item correctly. */
function correctAnswerFor(session: SessionRow, storeArg = store): AnswerPayload {
  const item = session.queue[session.cursor]!
  const assembled = assembleExercise(item, session.cursor, session, storeArg)
  switch (item.exerciseType) {
    case 'presentation':
    case 'writing':
    case 'speaking':
      return { kind: 'continue' }
    case 'flashcard':
      return { kind: 'flashcard', self: 'good' }
    case 'mc':
    case 'listeningMC':
      return { kind: 'choice', text: assembled.correctText ?? '' }
    case 'ordering':
      return { kind: 'ordering', tokens: assembled.displayAnswer.split(/\s+/) }
    default:
      return { kind: 'typed', text: assembled.accepted?.[0] ?? '' }
  }
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('answerCurrent', () => {
  it('updates FSRS exactly once per card per session', async () => {
    await onboard()
    await bulkPutCards([reviewCard('fr-lex-00034')])
    const session = await makeSession([mcItem('fr-lex-00034'), mcItem('fr-lex-00034')])

    const first = await answerCurrent(session, correctAnswerFor(session), 3000, store, NOW)
    const afterFirst = await getCard('fr:fr-lex-00034:recognition')
    expect(first.correct).toBe(true)
    expect(afterFirst!.stability).not.toBe(5)
    expect(afterFirst!.reps).toBe(3)

    // the same card scored again in this session: log-only, no FSRS change
    const second = await answerCurrent(first.session, correctAnswerFor(first.session), 3000, store, NOW + 1000)
    const afterSecond = await getCard('fr:fr-lex-00034:recognition')
    expect(second.done).toBe(true)
    expect(afterSecond).toEqual(afterFirst)

    const logs = await logsForSession('fr-test-0')
    expect(logs.map((l) => [l.firstAttempt, l.rating > 0])).toEqual([
      [true, true],
      [false, false],
    ])
  })

  it('wrong answers re-queue at cursor+min(4,remaining), then the end, then leech', async () => {
    await onboard()
    await bulkPutCards([reviewCard('fr-lex-00034')])
    const others = ['fr-lex-00001', 'fr-lex-00002', 'fr-lex-00025', 'fr-lex-00026', 'fr-lex-00033']
    await bulkPutCards(others.map(reviewCard))
    let session = await makeSession([mcItem('fr-lex-00034'), ...others.map((o) => mcItem(o))])

    // wrong on the first attempt: retry lands 4 slots ahead
    const wrong: AnswerPayload = { kind: 'choice', text: 'definitely wrong' }
    let out = await answerCurrent(session, wrong, 3000, store, NOW)
    session = out.session
    expect(session.queue).toHaveLength(7)
    expect(session.queue[4]).toEqual(mcItem('fr-lex-00034', true))

    // walk to the retry, fail it again: goes to the end
    while (session.cursor < 4) {
      out = await answerCurrent(session, correctAnswerFor(session), 3000, store, NOW)
      session = out.session
    }
    out = await answerCurrent(session, wrong, 3000, store, NOW)
    session = out.session
    expect(session.queue).toHaveLength(8)
    expect(session.queue[7]).toEqual(mcItem('fr-lex-00034', true))

    // fail the final retry: leech, no more re-queues
    while (session.cursor < 7) {
      out = await answerCurrent(session, correctAnswerFor(session), 3000, store, NOW)
      session = out.session
    }
    out = await answerCurrent(session, wrong, 3000, store, NOW)
    expect(out.session.queue).toHaveLength(8)
    expect(out.done).toBe(true)
    expect((await getCard('fr:fr-lex-00034:recognition'))!.leech).toBe(true)
  })

  it('retries and practice items log rating 0 and never touch FSRS', async () => {
    await onboard()
    await bulkPutCards([reviewCard('fr-lex-00034')])
    const session = await makeSession([
      { ...mcItem('fr-lex-00034'), isRetry: true },
      { kind: 'practice', itemId: 'fr-lex-00001', exerciseType: 'writing', isRetry: false },
    ])
    const before = await getCard('fr:fr-lex-00034:recognition')

    let out = await answerCurrent(session, correctAnswerFor(session), 3000, store, NOW)
    expect(await getCard('fr:fr-lex-00034:recognition')).toEqual(before)

    out = await answerCurrent(out.session, { kind: 'continue' }, 60000, store, NOW)
    expect(out.done).toBe(true)
    const logs = await logsForSession('fr-test-0')
    expect(logs.every((l) => l.rating === 0 && !l.firstAttempt)).toBe(true)
  })

  it('a lexeme presentation creates the recognition card (the introduction moment)', async () => {
    await onboard()
    const session = await makeSession([
      { kind: 'newIntro', itemId: 'fr-lex-00001', exerciseType: 'presentation', isRetry: false },
    ])
    expect(await getCard('fr:fr-lex-00001:recognition')).toBeUndefined()
    await answerCurrent(session, { kind: 'continue' }, 5000, store, NOW)
    const card = await getCard('fr:fr-lex-00001:recognition')
    expect(card).toBeDefined()
    expect(card!.state).toBe(0)
  })

  it('grammar intro creates the topic card; its exercises then score it', async () => {
    await onboard()
    const session = await makeSession([
      { kind: 'grammarIntro', itemId: 'fr-gram-articles', exerciseType: 'presentation', isRetry: false },
      { kind: 'review', cardId: 'fr:fr-gram-articles:grammar', itemId: 'fr-gram-articles', exerciseType: 'fillBlank', isRetry: false },
    ])
    let out = await answerCurrent(session, { kind: 'continue' }, 15000, store, NOW)
    expect(await getCard('fr:fr-gram-articles:grammar')).toBeDefined()

    out = await answerCurrent(out.session, correctAnswerFor(out.session), 5000, store, NOW)
    expect(out.correct).toBe(true)
    const card = await getCard('fr:fr-gram-articles:grammar')
    expect(card!.reps).toBe(1)
    expect(card!.stability).toBeGreaterThan(0)
  })
})

describe('finishSession', () => {
  it('rolls up day stats and drives the streak', async () => {
    await onboard()
    await bulkPutCards([reviewCard('fr-lex-00034')])
    let session = await makeSession([
      { kind: 'newIntro', itemId: 'fr-lex-00001', exerciseType: 'presentation', isRetry: false },
      mcItem('fr-lex-00034'),
    ])
    let out = await answerCurrent(session, { kind: 'continue' }, 4000, store, NOW)
    out = await answerCurrent(out.session, correctAnswerFor(out.session), 3000, store, NOW)
    expect(out.done).toBe(true)

    const day = dayKey(NOW)
    const stats = await getDayStat('fr', day)
    expect(stats).toMatchObject({ reviews: 1, newItems: 1, correct: 1 })
    expect(stats!.timeMs).toBe(7000)
    expect((await getProfile('fr'))!.streakCount).toBe(1)
    expect((await getProfile('fr'))!.streakLastDay).toBe(day)

    // second finish the same day keeps the streak at 1
    const s2: SessionRow = { ...session, id: 'fr-test-1', queue: [mcItem('fr-lex-00034')], cursor: 0 }
    await putSession(s2)
    await finishSession(s2, NOW + 1000)
    expect((await getProfile('fr'))!.streakCount).toBe(1)

    // next-day finish increments, a gap resets
    await finishSession({ ...s2, id: 'fr-test-2' }, NOW + DAY)
    expect((await getProfile('fr'))!.streakCount).toBe(2)
    await finishSession({ ...s2, id: 'fr-test-3' }, NOW + 4 * DAY)
    expect((await getProfile('fr'))!.streakCount).toBe(1)
  })
})

describe('resume after reload (integration)', () => {
  it('onboard -> generate -> answer 10 -> reopen db -> resume state is intact', async () => {
    await onboard()
    let session = await generateSession('fr', NOW, store, true)
    const originalLength = session.queue.length
    expect(originalLength).toBeGreaterThanOrEqual(10)

    for (let i = 0; i < 10; i++) {
      const out = await answerCurrent(session, correctAnswerFor(session), 4000, store, NOW + i * 5000)
      session = out.session
      expect(out.done).toBe(false)
    }
    expect(session.cursor).toBe(10)

    // simulate an app reload: a fresh Dexie connection over the same backend
    const reopened = new LinguaDB()
    const persisted = await reopened.sessions.get(session.id)
    expect(persisted).toBeDefined()
    expect(persisted!.cursor).toBe(10)
    expect(persisted!.queue).toEqual(session.queue)
    expect(persisted!.status).toBe('active')
    reopened.close()

    // the launch path offers this session for resume within 2 hours
    const resumable = await resumableSession('fr', NOW + 30 * 60 * 1000)
    expect(resumable?.id).toBe(session.id)

    // and abandons it after the window
    const stale = await resumableSession('fr', NOW + 3 * 60 * 60 * 1000)
    expect(stale).toBeUndefined()
    expect((await db.sessions.get(session.id))!.status).toBe('abandoned')
  })
})

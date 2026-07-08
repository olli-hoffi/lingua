import type { Lang } from '../content/types'
import type { ContentStore } from '../content/store'
import type { CardRow, QueueItem, ReviewLogRow, SessionRow } from '../db/schema'
import {
  addReviewLog,
  bumpDayStats,
  getActiveSession,
  getCard,
  getProfile,
  logsForSession,
  putCard,
  putProfile,
  putSession,
} from '../db/repo'
import { dayKey, isNextDay } from '../lib/dates'
import { cardId } from '../lib/ids'
import { applyRating, newCardRow } from '../srs/fsrsAdapter'
import { flashcardRating, mapRating, type GradeOutcome } from '../srs/ratings'
import { gradeMC } from '../exercises/graders/mc'
import { gradeOrdering } from '../exercises/graders/ordering'
import { gradeTyped } from '../exercises/graders/typed'
import { normalizeAnswer } from '../lib/normalize'
import { assembleExercise } from './assemble'

export type AnswerPayload =
  | { kind: 'choice'; text: string }
  | { kind: 'typed'; text: string }
  | { kind: 'ordering'; tokens: string[] }
  | { kind: 'flashcard'; self: 'again' | 'hard' | 'good' | 'easy' }
  | { kind: 'continue' } // presentation / practice completion

export interface AnswerOutcome {
  correct: boolean
  tolerance: GradeOutcome['tolerance']
  correctAnswer: string
  feedback?: string
  session: SessionRow
  done: boolean
}

const RESUME_WINDOW_MS = 2 * 60 * 60 * 1000

function cardIdFor(item: QueueItem, lang: Lang): string {
  if (item.cardId) return item.cardId
  return cardId(lang, item.itemId, item.kind === 'grammarIntro' ? 'grammar' : 'recognition')
}

function isScorable(item: QueueItem): boolean {
  return (
    item.kind !== 'practice' &&
    item.exerciseType !== 'presentation' &&
    item.exerciseType !== 'writing' &&
    item.exerciseType !== 'speaking'
  )
}

async function ensureCard(item: QueueItem, lang: Lang, store: ContentStore, now: number): Promise<CardRow> {
  const id = cardIdFor(item, lang)
  const existing = await getCard(id)
  if (existing) return existing
  const itemKind = store.grammarById(item.itemId) ? 'grammar' : 'lexeme'
  const cardType = (id.split(':')[2] ?? 'recognition') as CardRow['cardType']
  const fresh = newCardRow(lang, item.itemId, itemKind, cardType, now)
  await putCard(fresh)
  return fresh
}

/**
 * Grades the item under the session cursor, applies at most one FSRS update
 * per card per session (first scored attempt), logs the attempt, re-queues
 * wrong answers (retry #1 at cursor+min(4,remaining), retry #2 at the end,
 * then leech), advances the cursor, and persists queue + cursor (guardrail 12).
 */
export async function answerCurrent(
  session: SessionRow,
  answer: AnswerPayload,
  responseMs: number,
  store: ContentStore,
  now: number,
): Promise<AnswerOutcome> {
  const item = session.queue[session.cursor]
  if (!item || session.status !== 'active') {
    throw new Error('no active item at the cursor')
  }

  const assembled = assembleExercise(item, session.cursor, session, store)
  const lang = session.lang

  // ---- grade -------------------------------------------------------------
  let outcome: GradeOutcome = { correct: true, tolerance: 'exact' }
  let rating: 0 | 1 | 2 | 3 | 4 = 0
  const scorable = isScorable(item)

  if (scorable) {
    if (answer.kind === 'flashcard') {
      outcome = {
        correct: answer.self !== 'again',
        tolerance: answer.self === 'again' ? null : 'exact',
      }
      rating = flashcardRating(answer.self)
    } else if (answer.kind === 'choice') {
      // graded by option text, so display order can never desync the grade
      outcome =
        normalizeAnswer(answer.text) === normalizeAnswer(assembled.correctText ?? '')
          ? gradeMC(0, 0)
          : gradeMC(1, 0)
      rating = mapRating(outcome, responseMs, item.exerciseType, cardTypeOf(item, lang))
    } else if (answer.kind === 'typed') {
      outcome = gradeTyped(answer.text, assembled.accepted ?? [])
      rating = mapRating(outcome, responseMs, item.exerciseType, cardTypeOf(item, lang))
    } else if (answer.kind === 'ordering') {
      outcome = gradeOrdering(answer.tokens, assembled.displayAnswer)
      rating = mapRating(outcome, responseMs, item.exerciseType, cardTypeOf(item, lang))
    } else {
      throw new Error(`answer kind "${answer.kind}" does not score a ${item.exerciseType}`)
    }
  }

  // ---- introduce cards at their moments -----------------------------------
  if (item.exerciseType === 'presentation') {
    // lexeme presentation introduces the recognition card; a grammar intro
    // completes the topic intro and creates its grammar card
    await ensureCard(item, lang, store, now)
  }

  // ---- FSRS: first scored attempt only ------------------------------------
  let logged: ReviewLogRow
  if (scorable && !item.isRetry) {
    const card = await ensureCard(item, lang, store, now)
    const sessionLogs = await logsForSession(session.id)
    const alreadyRated = sessionLogs.some((l) => l.cardId === card.id && l.firstAttempt)
    if (!alreadyRated) {
      const updated = applyRating(card, rating as 1 | 2 | 3 | 4, now)
      await putCard(updated)
      logged = makeLog(session, item, lang, now, outcome, responseMs, rating, true, updated.stability)
    } else {
      logged = makeLog(session, item, lang, now, outcome, responseMs, 0, false)
    }
  } else {
    logged = makeLog(session, item, lang, now, outcome, responseMs, 0, false)
  }
  await addReviewLog(logged)

  // ---- re-queue wrong answers ----------------------------------------------
  const queue = [...session.queue]
  if (scorable && !outcome.correct) {
    const thisCardId = cardIdFor(item, lang)
    const retriesAlready = queue.filter(
      (q) => cardIdFor(q, lang) === thisCardId && q.isRetry,
    ).length
    if (retriesAlready === 0) {
      const remaining = queue.length - session.cursor
      queue.splice(session.cursor + Math.min(4, remaining), 0, { ...item, isRetry: true })
    } else if (retriesAlready === 1) {
      queue.push({ ...item, isRetry: true })
    } else {
      const card = await getCard(thisCardId)
      if (card && !card.leech) await putCard({ ...card, leech: true })
    }
  }

  // ---- advance + persist ------------------------------------------------------
  const cursor = session.cursor + 1
  const done = cursor >= queue.length
  const updatedSession: SessionRow = { ...session, queue, cursor }
  await putSession(updatedSession)
  if (done) await finishSession(updatedSession, now)

  return {
    correct: scorable ? outcome.correct : true,
    tolerance: scorable ? outcome.tolerance : null,
    correctAnswer: assembled.displayAnswer,
    feedback: assembled.feedback,
    session: done ? { ...updatedSession, status: 'done', completedAt: now } : updatedSession,
    done,
  }
}

function cardTypeOf(item: QueueItem, lang: Lang): CardRow['cardType'] {
  return (cardIdFor(item, lang).split(':')[2] ?? 'recognition') as CardRow['cardType']
}

function makeLog(
  session: SessionRow,
  item: QueueItem,
  lang: Lang,
  now: number,
  outcome: GradeOutcome,
  responseMs: number,
  rating: 0 | 1 | 2 | 3 | 4,
  firstAttempt: boolean,
  stabilityAfter?: number,
): ReviewLogRow {
  return {
    lang,
    cardId: cardIdFor(item, lang),
    itemId: item.itemId,
    sessionId: session.id,
    ts: now,
    exerciseType: item.exerciseType,
    correct: outcome.correct,
    responseMs,
    rating,
    firstAttempt,
    stabilityAfter,
  }
}

/** Rolls up day stats and the streak, then marks the session done. */
export async function finishSession(session: SessionRow, now: number): Promise<void> {
  const logs = await logsForSession(session.id)
  const scored = logs.filter((l) => l.firstAttempt)
  const introduced = new Set(
    logs
      .filter((l) => l.exerciseType === 'presentation' && !l.itemId.includes('-gram-'))
      .map((l) => l.itemId),
  )
  const day = dayKey(now)

  await bumpDayStats(session.lang, day, {
    reviews: scored.length,
    newItems: introduced.size,
    correct: scored.filter((l) => l.correct).length,
    timeMs: logs.reduce((s, l) => s + l.responseMs, 0),
  })

  const profile = await getProfile(session.lang)
  if (profile) {
    let streakCount = profile.streakCount
    if (profile.streakLastDay !== day) {
      streakCount = isNextDay(profile.streakLastDay, day) ? profile.streakCount + 1 : 1
    } else if (profile.streakCount === 0) {
      streakCount = 1
    }
    await putProfile({ ...profile, streakCount, streakLastDay: day, lastSessionAt: now })
  }

  await putSession({ ...session, status: 'done', completedAt: now })
}

/**
 * App-launch session recovery: an active session younger than 2 hours with
 * items remaining is resumable; anything older is marked abandoned.
 */
export async function resumableSession(lang: Lang, now: number): Promise<SessionRow | undefined> {
  const active = await getActiveSession(lang)
  if (!active) return undefined
  const fresh = now - active.startedAt < RESUME_WINDOW_MS
  const hasItems = active.cursor < active.queue.length
  if (fresh && hasItems) return active
  await putSession({ ...active, status: 'abandoned' })
  return undefined
}

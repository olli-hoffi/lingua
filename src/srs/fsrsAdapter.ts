// The ONLY file that imports ts-fsrs (guardrail 1). Date objects exist only
// here (guardrail 4); everything crossing this boundary is epoch-ms numbers.
import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  type Card as FsrsCard,
  type Grade,
  type State,
} from 'ts-fsrs'
import type { Lang } from '../content/types'
import type { CardRow, CardType } from '../db/schema'
import { cardId } from '../lib/ids'
import { FSRS_PARAMS } from './config'

const f = fsrs(generatorParameters(FSRS_PARAMS))

function rowToFsrs(row: CardRow): FsrsCard {
  return {
    due: new Date(row.due),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsedDays,
    scheduled_days: row.scheduledDays,
    learning_steps: 0,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as State,
    last_review: row.lastReview === undefined ? undefined : new Date(row.lastReview),
  }
}

function mergeFsrs(row: CardRow, card: FsrsCard): CardRow {
  return {
    ...row,
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: Number(card.state) as CardRow['state'],
    lastReview: card.last_review?.getTime(),
  }
}

/** Fresh card row, due immediately. */
export function newCardRow(
  lang: Lang,
  itemId: string,
  itemKind: 'lexeme' | 'grammar',
  cardType: CardType,
  now: number,
): CardRow {
  const empty = createEmptyCard(new Date(now))
  return mergeFsrs(
    {
      id: cardId(lang, itemId, cardType),
      lang,
      itemId,
      itemKind,
      cardType,
      due: now,
      stability: 0,
      difficulty: 0,
      reps: 0,
      lapses: 0,
      state: 0,
      scheduledDays: 0,
      elapsedDays: 0,
      suspended: false,
      leech: false,
      orphaned: false,
      createdAt: now,
    },
    empty,
  )
}

/** Applies one FSRS rating (1=Again 2=Hard 3=Good 4=Easy) and returns the updated row. */
export function applyRating(row: CardRow, rating: 1 | 2 | 3 | 4, now: number): CardRow {
  const record = f.next(rowToFsrs(row), new Date(now), rating as Grade)
  return mergeFsrs(row, record.card)
}

/** Probability of recall right now, in [0, 1]. */
export function retrievability(row: CardRow, now: number): number {
  // never-reviewed cards have no recall to estimate; sort them most-at-risk
  if (row.state === 0 || row.lastReview === undefined) return 0
  return f.get_retrievability(rowToFsrs(row), new Date(now), false)
}

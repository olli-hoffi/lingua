import type { CardType, ExerciseType } from '../db/schema'
import { thresholdFor } from './config'

export interface GradeOutcome {
  correct: boolean
  /** How the answer matched: exact, or via accent-folding / edit-distance-1 tolerance. */
  tolerance: 'exact' | 'accent' | 'typo' | null
}

/**
 * Deliberately Good-heavy mapping (Easy-inflation is FSRS's main failure
 * mode with derived ratings): wrong -> Again; tolerance-assisted or slow
 * correct -> Hard; correct within threshold -> Good. Easy never comes from
 * derived grading, only from explicit flashcard self-grades.
 */
export function mapRating(
  outcome: GradeOutcome,
  responseMs: number,
  exercise: ExerciseType,
  cardType: CardType,
): 1 | 2 | 3 {
  if (!outcome.correct) return 1
  if (outcome.tolerance === 'accent' || outcome.tolerance === 'typo') return 2
  if (responseMs > thresholdFor(exercise, cardType)) return 2
  return 3
}

/** The only source of Easy: the learner's own flashcard self-grade. */
export function flashcardRating(self: 'again' | 'hard' | 'good' | 'easy'): 1 | 2 | 3 | 4 {
  switch (self) {
    case 'again':
      return 1
    case 'hard':
      return 2
    case 'good':
      return 3
    case 'easy':
      return 4
  }
}

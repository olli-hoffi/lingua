import type { CardType, ExerciseType } from '../db/schema'

// FSRS does long-term scheduling only; the session engine owns all
// intra-session repetition (guardrail 1).
export const FSRS_PARAMS = {
  request_retention: 0.9,
  maximum_interval: 365,
  enable_fuzz: true,
  enable_short_term: false,
} as const

export const INTENSITY = {
  casual: { budgetMin: 10, newBudget: 4 },
  serious: { budgetMin: 25, newBudget: 10 },
  intensive: { budgetMin: 45, newBudget: 18 },
} as const

export type Intensity = keyof typeof INTENSITY

// Ladder thresholds (stability in days).
export const PRODUCTION_UNLOCK_STABILITY = 4
export const LISTENING_UNLOCK_STABILITY = 7

// Mastery definitions.
export const KNOWN_STABILITY = 7
export const MASTERED_STABILITY = 21
export const PREREQ_STABILITY = 7
export const TOPIC_ACCURACY_WINDOW = 10
export const TOPIC_ACCURACY_MIN = 0.8

// Correct-but-slower-than-this maps the rating down to Hard.
export function thresholdFor(exercise: ExerciseType, cardType: CardType): number {
  switch (exercise) {
    case 'mc':
      return cardType === 'grammar' ? 10000 : 8000
    case 'listeningMC':
      return 12000 // timer starts at audio end
    case 'cloze':
    case 'fillBlank':
      return 20000
    case 'typeTranslation':
      return 25000
    case 'ordering':
    case 'transformation':
      return 35000
    default:
      // flashcard is self-graded; presentation/writing/speaking are unscored.
      return Number.POSITIVE_INFINITY
  }
}

/** Average seconds per review item, used for budget math. */
export const AVG_REVIEW_SECONDS = 12
/** Share of the session budget reserved for reviews. */
export const REVIEW_BUDGET_SHARE = 0.65

/** Rough per-item cost in seconds, for slicing reviews into the budget. */
export function itemCostSeconds(exercise: ExerciseType): number {
  switch (exercise) {
    case 'mc':
    case 'flashcard':
      return 8
    case 'listeningMC':
      return 12
    case 'fillBlank':
    case 'cloze':
      return 15
    case 'typeTranslation':
      return 18
    case 'ordering':
    case 'transformation':
      return 25
    default:
      return 12
  }
}

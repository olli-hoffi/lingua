import type { Band, Lang } from '../content/types'

export type CardType = 'recognition' | 'production' | 'listening' | 'grammar'

export type ExerciseType =
  | 'mc'
  | 'typeTranslation'
  | 'fillBlank'
  | 'listeningMC'
  | 'ordering'
  | 'transformation'
  | 'cloze'
  | 'flashcard'
  | 'writing'
  | 'speaking'
  | 'presentation'

export interface CardRow {
  id: string // `${lang}:${itemId}:${cardType}`
  lang: Lang
  itemId: string
  itemKind: 'lexeme' | 'grammar'
  cardType: CardType
  due: number // epoch ms
  stability: number
  difficulty: number
  reps: number
  lapses: number
  state: 0 | 1 | 2 | 3 // FSRS State
  lastReview?: number
  scheduledDays: number
  elapsedDays: number
  suspended: boolean
  leech: boolean
  orphaned: boolean
  createdAt: number
}

export interface ReviewLogRow {
  // append-only; powers all analytics
  id?: number
  lang: Lang
  cardId: string
  itemId: string
  sessionId: string
  ts: number
  exerciseType: ExerciseType
  correct: boolean
  responseMs: number
  rating: 0 | 1 | 2 | 3 | 4 // 0 = not FSRS-scored (retry / practice-only)
  firstAttempt: boolean
  stabilityAfter?: number
}

export interface QueueItem {
  kind: 'review' | 'newIntro' | 'grammarIntro' | 'practice'
  cardId?: string
  itemId: string
  exerciseType: ExerciseType
  isRetry: boolean
}

export interface SessionRow {
  id: string
  lang: Lang
  startedAt: number
  completedAt?: number
  status: 'active' | 'done' | 'abandoned'
  seed: number
  queue: QueueItem[]
  cursor: number
  plannedMin: number
}

export interface ProfileRow {
  lang: Lang // PK: one profile per language
  startingLevel: 'beginner' | Band
  intensity: 'casual' | 'serious' | 'intensive'
  createdAt: number
  lastSessionAt?: number
  streakCount: number
  streakLastDay: string
}

export interface DayStatRow {
  // rollup at session end; makes the dashboard trivial
  lang: Lang
  day: string // compound PK [lang+day]
  reviews: number
  newItems: number
  correct: number
  timeMs: number
}

export interface SettingRow {
  key: string
  value: unknown
}

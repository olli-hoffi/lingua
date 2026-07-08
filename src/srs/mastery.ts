import type { GrammarTopic } from '../content/types'
import type { CardRow, ReviewLogRow } from '../db/schema'
import {
  KNOWN_STABILITY,
  MASTERED_STABILITY,
  PREREQ_STABILITY,
  TOPIC_ACCURACY_MIN,
  TOPIC_ACCURACY_WINDOW,
} from './config'

/**
 * Lexeme knowledge k: introduced 0.25, known (recognition stability >= 7d)
 * 0.5, mastered (production stability >= 21d) 1.0. No cards yet: 0.
 */
export function lexemeKnowledge(cardsForLexeme: CardRow[]): 0 | 0.25 | 0.5 | 1 {
  const recognition = cardsForLexeme.find((c) => c.cardType === 'recognition')
  if (!recognition) return 0
  const production = cardsForLexeme.find((c) => c.cardType === 'production')
  if (production && production.stability >= MASTERED_STABILITY) return 1
  if (recognition.stability >= KNOWN_STABILITY) return 0.5
  return 0.25
}

/** A topic unlocks once every prereq's grammar card has stability >= 7. */
export function topicUnlocked(
  topic: GrammarTopic,
  grammarCardsByItemId: Map<string, CardRow>,
): boolean {
  return topic.prereqIds.every(
    (pid) => (grammarCardsByItemId.get(pid)?.stability ?? 0) >= PREREQ_STABILITY,
  )
}

/**
 * Mastered: grammar card stability >= 21d AND >= 80% accuracy over the last
 * 10 topic exercises (needs a full window of 10 to qualify).
 */
export function topicMastered(
  card: CardRow | undefined,
  topicLogs: ReviewLogRow[],
): boolean {
  if (!card || card.stability < MASTERED_STABILITY) return false
  if (topicLogs.length < TOPIC_ACCURACY_WINDOW) return false
  const window = [...topicLogs]
    .sort((a, b) => a.ts - b.ts)
    .slice(-TOPIC_ACCURACY_WINDOW)
  const accuracy = window.filter((l) => l.correct).length / window.length
  return accuracy >= TOPIC_ACCURACY_MIN
}

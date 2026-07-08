import type { GrammarExercise, GrammarTopic } from '../content/types'
import type { ContentStore } from '../content/store'
import type { CardRow, ExerciseType } from '../db/schema'
import { hashSeed, mulberry32, pick } from '../lib/prng'

/**
 * Chooses the renderer for a review card (brief's per-card distributions):
 * - recognition: New/Learning -> mc; Review -> flashcard .5 / mc .3 / listeningMC .2 (if TTS)
 * - production: typeTranslation .6 / cloze .4 (cloze only when a target exists)
 * - listening: listeningMC (the component renders a reading variant without TTS)
 * - grammar: rotate through the topic's authored exercise types
 */
export function pickExercise(
  card: CardRow,
  rng: () => number,
  tts: boolean,
  store: ContentStore,
): ExerciseType {
  switch (card.cardType) {
    case 'recognition': {
      if (card.state === 0 || card.state === 1) return 'mc'
      const r = rng()
      if (tts) {
        if (r < 0.5) return 'flashcard'
        if (r < 0.8) return 'mc'
        return 'listeningMC'
      }
      return r < 0.5 ? 'flashcard' : 'mc'
    }
    case 'production': {
      if (store.clozeSentencesFor(card.itemId).length === 0) return 'typeTranslation'
      return rng() < 0.6 ? 'typeTranslation' : 'cloze'
    }
    case 'listening':
      return 'listeningMC'
    case 'grammar': {
      const topic = store.grammarById(card.itemId)
      const types = [...new Set((topic?.exercises ?? []).map((e) => e.type))]
      if (types.length === 0) return 'mc'
      return pick(rng, types)
    }
  }
}

/**
 * Deterministic per-queue-item randomness: the session player and the grader
 * must assemble the identical exercise (options, order, chosen sentence)
 * before and after a reload, so everything derives from (seed, item, index).
 */
export function itemRng(seed: number, itemId: string, queueIndex: number): () => number {
  return mulberry32(hashSeed(`${seed}:${itemId}:${queueIndex}`))
}

/** The concrete authored grammar exercise for a queue slot, deterministically. */
export function grammarExerciseFor(
  topic: GrammarTopic,
  type: ExerciseType,
  seed: number,
  queueIndex: number,
): GrammarExercise | undefined {
  const ofType = topic.exercises.filter((e) => e.type === type)
  if (ofType.length === 0) return undefined
  return pick(itemRng(seed, `${topic.id}:${type}`, queueIndex), ofType)
}

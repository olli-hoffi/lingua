import { describe, expect, it } from 'vitest'
import frA1 from '../../content/packs/fr/a1.json'
import frGrammar from '../../content/packs/fr/grammar.json'
import type { ContentPack, GrammarTopic } from '../content/types'
import { ContentStore } from '../content/store'
import type { CardRow } from '../db/schema'
import { mulberry32 } from '../lib/prng'
import { pickDistractors } from './distractors'
import { grammarExerciseFor, itemRng, pickExercise } from './exercisePicker'

const store = new ContentStore([frA1 as ContentPack], frGrammar as GrammarTopic[])

const card = (overrides: Partial<CardRow>): CardRow => ({
  id: 'fr:fr-lex-00034:recognition',
  lang: 'fr',
  itemId: 'fr-lex-00034', // chien
  itemKind: 'lexeme',
  cardType: 'recognition',
  due: 0,
  stability: 5,
  difficulty: 5,
  reps: 2,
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

describe('pickDistractors', () => {
  const chien = store.lexemeById('fr-lex-00034')!

  it('returns n distractors, deterministic for the same seed', () => {
    const a = pickDistractors(chien, store, mulberry32(9))
    const b = pickDistractors(chien, store, mulberry32(9))
    expect(a.map((l) => l.id)).toEqual(b.map((l) => l.id))
    expect(a).toHaveLength(3)
  })

  it('never includes the target and prefers same-POS neighbours', () => {
    const out = pickDistractors(chien, store, mulberry32(1))
    expect(out.map((l) => l.id)).not.toContain(chien.id)
    for (const l of out) expect(l.pos).toBe('noun')
  })

  it('keeps translations mutually distinct (single right answer)', () => {
    // "bien" translates as well/good and "bon" as good: only one may appear
    const bon = store.lexemeById('fr-lex-00037')!
    const out = pickDistractors(bon, store, mulberry32(2))
    const translations = out.flatMap((l) => l.translations.map((t) => t.toLowerCase()))
    expect(translations).not.toContain('good')
    const unique = new Set(translations)
    expect(unique.size).toBe(translations.length)
  })
})

describe('pickExercise', () => {
  it('recognition in New/Learning is always mc', () => {
    for (let seed = 0; seed < 20; seed++) {
      expect(pickExercise(card({ state: 0 }), mulberry32(seed), true, store)).toBe('mc')
      expect(pickExercise(card({ state: 1 }), mulberry32(seed), true, store)).toBe('mc')
    }
  })

  it('recognition in Review mixes flashcard/mc/listeningMC only with TTS', () => {
    const withTts = new Set<string>()
    const withoutTts = new Set<string>()
    for (let seed = 0; seed < 300; seed++) {
      withTts.add(pickExercise(card({}), mulberry32(seed), true, store))
      withoutTts.add(pickExercise(card({}), mulberry32(seed), false, store))
    }
    expect(withTts).toEqual(new Set(['flashcard', 'mc', 'listeningMC']))
    expect(withoutTts).toEqual(new Set(['flashcard', 'mc']))
  })

  it('production picks typeTranslation/cloze, but never cloze without targets', () => {
    const seen = new Set<string>()
    for (let seed = 0; seed < 200; seed++) {
      seen.add(
        pickExercise(card({ cardType: 'production', itemId: 'fr-lex-00034' }), mulberry32(seed), true, store),
      )
    }
    expect(seen).toEqual(new Set(['typeTranslation', 'cloze']))
    // fr-lex-00005 (au revoir) has no clozeTargets in the seed
    for (let seed = 0; seed < 50; seed++) {
      expect(
        pickExercise(card({ cardType: 'production', itemId: 'fr-lex-00005' }), mulberry32(seed), true, store),
      ).toBe('typeTranslation')
    }
  })

  it('listening is always listeningMC; grammar rotates authored types', () => {
    expect(pickExercise(card({ cardType: 'listening' }), mulberry32(3), true, store)).toBe('listeningMC')
    const types = new Set<string>()
    for (let seed = 0; seed < 200; seed++) {
      types.add(
        pickExercise(
          card({ cardType: 'grammar', itemId: 'fr-gram-negation', itemKind: 'grammar' }),
          mulberry32(seed),
          true,
          store,
        ),
      )
    }
    expect(types).toEqual(new Set(['mc', 'fillBlank', 'ordering', 'transformation']))
  })
})

describe('deterministic item assembly', () => {
  it('itemRng reproduces the same stream for the same slot', () => {
    const a = itemRng(42, 'fr-lex-00034', 7)
    const b = itemRng(42, 'fr-lex-00034', 7)
    const c = itemRng(42, 'fr-lex-00034', 8)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
    expect(a()).not.toBe(c())
  })

  it('grammarExerciseFor is stable per (seed, slot) and respects the type', () => {
    const topic = store.grammarById('fr-gram-negation')!
    const first = grammarExerciseFor(topic, 'mc', 42, 3)
    const second = grammarExerciseFor(topic, 'mc', 42, 3)
    expect(first).toEqual(second)
    expect(first?.type).toBe('mc')
    expect(grammarExerciseFor(topic, 'writing', 42, 3)).toBeUndefined()
  })
})

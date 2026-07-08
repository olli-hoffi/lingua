import type { Lexeme } from '../content/types'
import type { ContentStore } from '../content/store'
import { levenshtein } from '../lib/levenshtein'
import { foldAccents, normalizeAnswer } from '../lib/normalize'
import { shuffle } from '../lib/prng'

/**
 * Scores candidates by same POS + frequency-rank proximity + orthographic
 * similarity, takes the top n with mutually distinct translations (none
 * overlapping the target's either, so the MC has exactly one right answer),
 * and orders them via the seeded rng.
 */
export function pickDistractors(
  target: Lexeme,
  store: ContentStore,
  rng: () => number,
  n = 3,
): Lexeme[] {
  const scored = store
    .lexemesByFreq()
    .filter((l) => l.id !== target.id)
    .map((l) => {
      let score = 0
      if (l.pos === target.pos) score += 3
      score += 2 / (1 + Math.abs(l.freqRank - target.freqRank) / 25)
      const a = foldAccents(l.lemma.toLowerCase())
      const b = foldAccents(target.lemma.toLowerCase())
      score += 1 - levenshtein(a, b) / Math.max(a.length, b.length, 1)
      return { lexeme: l, score }
    })
    .sort((x, y) => y.score - x.score)

  const taken = new Set(target.translations.map(normalizeAnswer))
  const out: Lexeme[] = []
  for (const { lexeme } of scored) {
    if (out.length >= n) break
    if (lexeme.translations.some((t) => taken.has(normalizeAnswer(t)))) continue
    out.push(lexeme)
    for (const t of lexeme.translations) taken.add(normalizeAnswer(t))
  }
  return shuffle(rng, out)
}

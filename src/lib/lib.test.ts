import { describe, expect, it } from 'vitest'
import { hashSeed, mulberry32, pick, shuffle } from './prng'
import { foldAccents, normalizeAnswer } from './normalize'
import { levenshtein } from './levenshtein'
import { dayKey, isNextDay } from './dates'
import { cardId, newSessionId } from './ids'

describe('prng', () => {
  it('hashSeed is stable and input-sensitive', () => {
    expect(hashSeed('fr:2026-07-05:0')).toBe(hashSeed('fr:2026-07-05:0'))
    expect(hashSeed('fr:2026-07-05:0')).not.toBe(hashSeed('fr:2026-07-05:1'))
    expect(hashSeed('af:2026-07-05:0')).not.toBe(hashSeed('fr:2026-07-05:0'))
  })

  it('mulberry32 is deterministic per seed', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    const c = mulberry32(43)
    const seqA = [a(), a(), a(), a(), a()]
    const seqB = [b(), b(), b(), b(), b()]
    const seqC = [c(), c(), c(), c(), c()]
    expect(seqA).toEqual(seqB)
    expect(seqA).not.toEqual(seqC)
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('shuffle is a deterministic permutation and does not mutate', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8]
    const out1 = shuffle(mulberry32(7), input)
    const out2 = shuffle(mulberry32(7), input)
    expect(out1).toEqual(out2)
    expect([...out1].sort((x, y) => x - y)).toEqual(input)
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('pick selects deterministically', () => {
    expect(pick(mulberry32(1), ['a', 'b', 'c'])).toBe(pick(mulberry32(1), ['a', 'b', 'c']))
  })
})

describe('normalizeAnswer', () => {
  it.each([
    ["  L'école  ! ", "l'école"],
    ['Bonjour.', 'bonjour'],
    ['ça  va   bien', 'ça va bien'],
    ['Merci beaucoup !', 'merci beaucoup'],
    ['l’école', "l'école"], // iOS smart apostrophe
    ['Ek weet nie.', 'ek weet nie'],
    ['HALLO', 'hallo'],
  ])('normalizes %j to %j', (input, expected) => {
    expect(normalizeAnswer(input)).toBe(expected)
  })
})

describe('foldAccents', () => {
  it.each([
    ['école', 'ecole'],
    ['môre', 'more'],
    ['geëet', 'geeet'],
    ['sœur', 'soeur'],
    ['être', 'etre'],
    ['plain', 'plain'],
  ])('folds %j to %j', (input, expected) => {
    expect(foldAccents(input)).toBe(expected)
  })
})

describe('levenshtein', () => {
  it.each([
    ['kitten', 'sitting', 3],
    ['bonjour', 'bonjou', 1],
    ['bonjour', 'bonjour', 0],
    ['', 'abc', 3],
    ['abc', '', 3],
    ['maison', 'maisons', 1],
    ['chat', 'chien', 3],
  ])('d(%j, %j) = %i', (a, b, expected) => {
    expect(levenshtein(a, b)).toBe(expected)
  })
})

describe('dates', () => {
  it('dayKey uses the local calendar day', () => {
    const lateEvening = new Date(2026, 6, 5, 23, 59).getTime()
    const earlyMorning = new Date(2026, 6, 6, 0, 1).getTime()
    expect(dayKey(lateEvening)).toBe('2026-07-05')
    expect(dayKey(earlyMorning)).toBe('2026-07-06')
  })

  it('isNextDay handles month and year boundaries', () => {
    expect(isNextDay('2026-07-05', '2026-07-06')).toBe(true)
    expect(isNextDay('2026-01-31', '2026-02-01')).toBe(true)
    expect(isNextDay('2026-12-31', '2027-01-01')).toBe(true)
    expect(isNextDay('2026-07-05', '2026-07-07')).toBe(false)
    expect(isNextDay('2026-07-05', '2026-07-05')).toBe(false)
  })
})

describe('ids', () => {
  it('formats card and session ids', () => {
    expect(cardId('fr', 'fr-lex-00001', 'recognition')).toBe('fr:fr-lex-00001:recognition')
    expect(newSessionId('af', 1751745600000, 2)).toBe('af-1751745600000-2')
  })
})

import { describe, expect, it } from 'vitest'
import { gradeCloze } from './cloze'
import { gradeMC } from './mc'
import { gradeOrdering } from './ordering'
import { gradeTyped } from './typed'

describe('gradeTyped', () => {
  it.each([
    // exact after normalization
    ['bonjour', ['hello'], false, null],
    ['hello', ['hello', 'good morning'], true, 'exact'],
    ['  Hello ', ['hello'], true, 'exact'],
    ['Good morning.', ['hello', 'good morning'], true, 'exact'],
    // accent folding caps at Hard
    ['ecole', ['école'], true, 'accent'],
    ['etre', ['être'], true, 'accent'],
    ['more', ['môre'], true, 'accent'],
    // single typo, only when the answer is >= 4 chars
    ['bonjuor', ['bonjour'], false, null], // transposition = distance 2
    ['bonjou', ['bonjour'], true, 'typo'],
    ['bonjoir', ['bonjour'], true, 'typo'],
    ['ou', ['où'], true, 'accent'], // short but accent-fold still applies
    ['oi', ['oui'], false, null], // < 4 chars: no typo tolerance
    // alt forms are accepted exactly
    ['sais', ['savoir', 'sais', 'sait'], true, 'exact'],
    // smart apostrophe from iOS keyboards
    ['l’école', ["l'école"], true, 'exact'],
    // empty input is always wrong
    ['   ', ['hello'], false, null],
    // wrong stays wrong
    ['chien', ['chat'], false, null],
  ] as const)('gradeTyped(%j, %j) -> correct=%j tolerance=%j', (input, accepted, correct, tolerance) => {
    expect(gradeTyped(input, [...accepted])).toEqual({ correct, tolerance })
  })

  it('prefers exact over typo when both could match', () => {
    expect(gradeTyped('sait', ['sais', 'sait'])).toEqual({ correct: true, tolerance: 'exact' })
  })
})

describe('gradeMC', () => {
  it('grades by index', () => {
    expect(gradeMC(0, 0)).toEqual({ correct: true, tolerance: 'exact' })
    expect(gradeMC(2, 0)).toEqual({ correct: false, tolerance: null })
  })
})

describe('gradeOrdering', () => {
  it('accepts the right order, with punctuation-insensitive comparison', () => {
    expect(gradeOrdering(['Je', 'ne', 'sais', 'pas'], 'Je ne sais pas')).toEqual({
      correct: true,
      tolerance: 'exact',
    })
    expect(gradeOrdering(['Je', 'ne', 'sais', 'pas'], 'Je ne sais pas.')).toEqual({
      correct: true,
      tolerance: 'exact',
    })
    expect(gradeOrdering(['ne', 'Je', 'sais', 'pas'], 'Je ne sais pas')).toEqual({
      correct: false,
      tolerance: null,
    })
  })
})

describe('gradeCloze', () => {
  it('accepts surface form and alt forms with typed tolerances', () => {
    expect(gradeCloze('parles', 'parles')).toEqual({ correct: true, tolerance: 'exact' })
    expect(gradeCloze('parle', 'parles')).toEqual({ correct: true, tolerance: 'typo' })
    expect(gradeCloze('geeet', 'geëet', ['geeet'])).toEqual({ correct: true, tolerance: 'exact' })
    expect(gradeCloze('mange', 'parles')).toEqual({ correct: false, tolerance: null })
  })
})

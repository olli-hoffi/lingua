import { describe, expect, it } from 'vitest'
import { applyRating, newCardRow, retrievability } from './fsrsAdapter'
import { flashcardRating, mapRating } from './ratings'

const T0 = new Date(2026, 6, 5, 9, 0).getTime()
const DAY = 24 * 60 * 60 * 1000

describe('fsrsAdapter', () => {
  it('creates fresh cards in New state, due now, with epoch-ms numbers', () => {
    const row = newCardRow('fr', 'fr-lex-00001', 'lexeme', 'recognition', T0)
    expect(row.id).toBe('fr:fr-lex-00001:recognition')
    expect(row.state).toBe(0)
    expect(row.due).toBe(T0)
    expect(typeof row.due).toBe('number')
    expect(row.reps).toBe(0)
    expect(row.suspended).toBe(false)
  })

  it('Good on a new card schedules into the future in Review state', () => {
    const row = applyRating(newCardRow('fr', 'x', 'lexeme', 'recognition', T0), 3, T0)
    expect(row.state).toBe(2) // long-term scheduler: straight to Review
    expect(row.due).toBeGreaterThan(T0)
    expect(row.stability).toBeGreaterThan(0)
    expect(row.reps).toBe(1)
    expect(typeof row.due).toBe('number')
    expect(row.lastReview).toBe(T0)
  })

  it('Again shortens and lapses relative to Good', () => {
    const base = applyRating(newCardRow('fr', 'x', 'lexeme', 'recognition', T0), 3, T0)
    const later = T0 + 5 * DAY
    const good = applyRating(base, 3, later)
    const again = applyRating(base, 1, later)
    expect(again.stability).toBeLessThan(good.stability)
    expect(again.due - later).toBeLessThan(good.due - later)
    expect(again.lapses).toBe(base.lapses + 1)
    expect(good.lapses).toBe(base.lapses)
  })

  it('maximum_interval binds: intervals stay ~1 year even at huge stability', () => {
    let row = newCardRow('fr', 'x', 'lexeme', 'recognition', T0)
    let now = T0
    for (let i = 0; i < 40; i++) {
      row = applyRating(row, 4, now)
      now = row.due
      // ts-fsrs applies its fuzz delta around the capped interval, so the
      // scheduled days sit at 365 +/- a few days instead of hard-clamping.
      expect(row.scheduledDays).toBeLessThanOrEqual(372)
    }
    // stability grows into the thousands of days; the cap must still bind
    expect(row.stability).toBeGreaterThan(1000)
    expect(row.scheduledDays).toBeGreaterThan(350)
  })

  it('retrievability stays in [0,1] and decays over time', () => {
    const row = applyRating(newCardRow('fr', 'x', 'lexeme', 'recognition', T0), 3, T0)
    const rNow = retrievability(row, T0 + 1000)
    const rLater = retrievability(row, T0 + 30 * DAY)
    expect(rNow).toBeGreaterThan(0)
    expect(rNow).toBeLessThanOrEqual(1)
    expect(rLater).toBeLessThan(rNow)
    expect(rLater).toBeGreaterThanOrEqual(0)
  })
})

describe('mapRating', () => {
  const ok = { correct: true, tolerance: 'exact' as const }
  const accent = { correct: true, tolerance: 'accent' as const }
  const typo = { correct: true, tolerance: 'typo' as const }
  const wrong = { correct: false, tolerance: null }

  it.each([
    // wrong is Again regardless of anything
    [wrong, 1000, 'mc', 'recognition', 1],
    [wrong, 1000, 'typeTranslation', 'production', 1],
    // tolerance caps at Hard even when fast
    [accent, 1000, 'typeTranslation', 'production', 2],
    [typo, 1000, 'cloze', 'production', 2],
    // per-type speed thresholds
    [ok, 7900, 'mc', 'recognition', 3],
    [ok, 8100, 'mc', 'recognition', 2],
    [ok, 9500, 'mc', 'grammar', 3], // grammar MC threshold is 10s
    [ok, 10500, 'mc', 'grammar', 2],
    [ok, 11900, 'listeningMC', 'listening', 3],
    [ok, 12100, 'listeningMC', 'listening', 2],
    [ok, 19000, 'cloze', 'production', 3],
    [ok, 21000, 'cloze', 'production', 2],
    [ok, 24000, 'typeTranslation', 'production', 3],
    [ok, 26000, 'typeTranslation', 'production', 2],
    [ok, 34000, 'ordering', 'grammar', 3],
    [ok, 36000, 'ordering', 'grammar', 2],
    [ok, 34000, 'transformation', 'grammar', 3],
    [ok, 36000, 'transformation', 'grammar', 2],
  ] as const)('%o at %ims on %s/%s -> %i', (outcome, ms, ex, ct, expected) => {
    expect(mapRating(outcome, ms, ex, ct)).toBe(expected)
  })

  it('flashcard self-grades map 1:1 (the only source of Easy)', () => {
    expect(flashcardRating('again')).toBe(1)
    expect(flashcardRating('hard')).toBe(2)
    expect(flashcardRating('good')).toBe(3)
    expect(flashcardRating('easy')).toBe(4)
  })
})

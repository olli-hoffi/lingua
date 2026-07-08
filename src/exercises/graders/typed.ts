import { levenshtein } from '../../lib/levenshtein'
import { foldAccents, normalizeAnswer } from '../../lib/normalize'
import type { GradeOutcome } from '../../srs/ratings'

/**
 * Grades free-typed answers against the accepted list (translations, answers,
 * altForms). Exact after normalization wins; accent-folded and single-typo
 * matches count as correct but carry a tolerance flag that caps the FSRS
 * rating at Hard.
 */
export function gradeTyped(input: string, accepted: string[]): GradeOutcome {
  const norm = normalizeAnswer(input)
  if (norm.length === 0) return { correct: false, tolerance: null }
  const candidates = accepted.map(normalizeAnswer).filter((c) => c.length > 0)

  if (candidates.includes(norm)) return { correct: true, tolerance: 'exact' }

  const folded = foldAccents(norm)
  if (candidates.some((c) => foldAccents(c) === folded))
    return { correct: true, tolerance: 'accent' }

  if (norm.length >= 4 && candidates.some((c) => levenshtein(norm, c) === 1))
    return { correct: true, tolerance: 'typo' }

  return { correct: false, tolerance: null }
}

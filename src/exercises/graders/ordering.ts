import { normalizeAnswer } from '../../lib/normalize'
import type { GradeOutcome } from '../../srs/ratings'

/** Token order either matches the answer sentence or it does not. */
export function gradeOrdering(chosen: string[], answer: string): GradeOutcome {
  const correct = normalizeAnswer(chosen.join(' ')) === normalizeAnswer(answer)
  return { correct, tolerance: correct ? 'exact' : null }
}

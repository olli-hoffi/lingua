import type { GradeOutcome } from '../../srs/ratings'

export function gradeMC(chosenIndex: number, correctIndex: number): GradeOutcome {
  const correct = chosenIndex === correctIndex
  return { correct, tolerance: correct ? 'exact' : null }
}

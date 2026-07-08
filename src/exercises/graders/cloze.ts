import type { GradeOutcome } from '../../srs/ratings'
import { gradeTyped } from './typed'

/** A cloze accepts the sentence's surface form plus any listed alt forms. */
export function gradeCloze(
  input: string,
  surfaceForm: string,
  altForms: string[] = [],
): GradeOutcome {
  return gradeTyped(input, [surfaceForm, ...altForms])
}

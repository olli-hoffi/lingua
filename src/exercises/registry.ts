import type { ComponentType } from 'react'
import type { ExerciseType } from '../db/schema'
import { Flashcard } from './components/Flashcard'
import { ListeningMC } from './components/ListeningMC'
import { MC } from './components/MC'
import { Ordering } from './components/Ordering'
import { Presentation } from './components/Presentation'
import { Speaking } from './components/Speaking'
import { TypedExercise } from './components/TypedExercise'
import { Writing } from './components/Writing'
import type { ExerciseProps } from './components/shared'

/** ExerciseType -> renderer. The engine schedules; these only display. */
export const EXERCISE_COMPONENTS: Record<ExerciseType, ComponentType<ExerciseProps>> = {
  presentation: Presentation,
  mc: MC,
  listeningMC: ListeningMC,
  flashcard: Flashcard,
  typeTranslation: TypedExercise,
  fillBlank: TypedExercise,
  cloze: TypedExercise,
  transformation: TypedExercise,
  ordering: Ordering,
  writing: Writing,
  speaking: Speaking,
}

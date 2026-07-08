import { useState, type FormEvent } from 'react'
import { Button } from '../../ui/Button'
import { AnswerInput, Instruction, PromptCard, type ExerciseProps } from './shared'

/** Shared form for typeTranslation, fillBlank, cloze and transformation. */
export function TypedExercise({ assembled, disabled, onSubmit }: ExerciseProps) {
  const [value, setValue] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!disabled && value.trim().length > 0) onSubmit({ kind: 'typed', text: value })
  }

  const isBlank = assembled.exerciseType === 'fillBlank' || assembled.exerciseType === 'cloze'

  return (
    <form onSubmit={submit} className="space-y-5">
      <Instruction>{assembled.instruction ?? 'Type your answer'}</Instruction>
      <PromptCard>
        {isBlank ? (
          <p className="text-xl leading-relaxed font-medium">
            {assembled.prompt.split('___').map((part, i, arr) => (
              <span key={i}>
                {part}
                {i < arr.length - 1 && (
                  <span className="mx-1 inline-block min-w-16 rounded bg-accent-soft px-2 text-center text-accent">
                    …
                  </span>
                )}
              </span>
            ))}
          </p>
        ) : (
          <h2 className="text-2xl font-bold tracking-tight">{assembled.prompt}</h2>
        )}
        {assembled.hint && <p className="mt-2 text-sm text-ink-muted">{assembled.hint}</p>}
      </PromptCard>
      <AnswerInput
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Your answer"
        disabled={disabled}
        autoFocus
      />
      <Button type="submit" full disabled={disabled || value.trim().length === 0}>
        Check
      </Button>
    </form>
  )
}

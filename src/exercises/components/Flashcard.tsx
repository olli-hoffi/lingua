import { useState } from 'react'
import { Button } from '../../ui/Button'
import { Instruction, PromptCard, SpeakButton, type ExerciseProps } from './shared'

export function Flashcard({ assembled, lang, tts, disabled, onSubmit }: ExerciseProps) {
  const [revealed, setRevealed] = useState(false)

  return (
    <div className="space-y-5">
      <Instruction>Recall, then check yourself</Instruction>
      <PromptCard>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-3xl font-bold tracking-tight">{assembled.prompt}</h2>
          {tts && assembled.audioText && <SpeakButton text={assembled.audioText} lang={lang} />}
        </div>
        {revealed && <p className="mt-4 text-xl text-ink">{assembled.back}</p>}
      </PromptCard>

      {!revealed ? (
        <Button full onClick={() => setRevealed(true)}>
          Show answer
        </Button>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          <Button variant="danger" disabled={disabled} onClick={() => onSubmit({ kind: 'flashcard', self: 'again' })}>
            Again
          </Button>
          <Button variant="secondary" disabled={disabled} onClick={() => onSubmit({ kind: 'flashcard', self: 'hard' })}>
            Hard
          </Button>
          <Button variant="success" disabled={disabled} onClick={() => onSubmit({ kind: 'flashcard', self: 'good' })}>
            Good
          </Button>
          <Button variant="ghost" disabled={disabled} onClick={() => onSubmit({ kind: 'flashcard', self: 'easy' })}>
            Easy
          </Button>
        </div>
      )}
    </div>
  )
}

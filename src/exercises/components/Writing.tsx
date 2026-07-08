import { useState } from 'react'
import { Button } from '../../ui/Button'
import { Instruction, PromptCard, type ExerciseProps } from './shared'

export function Writing({ assembled, disabled, onSubmit }: ExerciseProps) {
  const [text, setText] = useState('')

  return (
    <div className="space-y-5">
      <Instruction>{assembled.instruction}</Instruction>
      <PromptCard>
        <p className="text-lg font-medium">{assembled.prompt}</p>
      </PromptCard>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Write here. This stays on your device and is not graded."
        className="w-full rounded-control border border-line bg-surface px-4 py-3.5 text-[16px] shadow-soft outline-none focus:border-accent"
      />
      <Button full disabled={disabled} onClick={() => onSubmit({ kind: 'continue' })}>
        Done writing
      </Button>
    </div>
  )
}

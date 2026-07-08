import { useState } from 'react'
import { Button } from '../../ui/Button'
import { Instruction, type ExerciseProps } from './shared'

export function Ordering({ assembled, disabled, onSubmit }: ExerciseProps) {
  const source = assembled.tokens ?? []
  // track tokens by index so duplicates stay distinct
  const [chosen, setChosen] = useState<number[]>([])

  const remaining = source.map((_, i) => i).filter((i) => !chosen.includes(i))

  return (
    <div className="space-y-5">
      <Instruction>{assembled.prompt}</Instruction>
      <div className="min-h-16 rounded-card border border-dashed border-line bg-surface-2 p-3">
        <div className="flex flex-wrap gap-2">
          {chosen.map((idx) => (
            <button
              key={idx}
              type="button"
              disabled={disabled}
              onClick={() => setChosen(chosen.filter((c) => c !== idx))}
              className="rounded-control bg-accent px-3.5 py-2 font-medium text-on-accent"
            >
              {source[idx]}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {remaining.map((idx) => (
          <button
            key={idx}
            type="button"
            data-testid="token-pool"
            disabled={disabled}
            onClick={() => setChosen([...chosen, idx])}
            className="rounded-control border border-line bg-surface px-3.5 py-2 font-medium shadow-soft active:bg-accent-soft"
          >
            {source[idx]}
          </button>
        ))}
      </div>
      <Button
        full
        disabled={disabled || chosen.length !== source.length}
        onClick={() => onSubmit({ kind: 'ordering', tokens: chosen.map((i) => source[i] ?? '') })}
      >
        Check
      </Button>
    </div>
  )
}

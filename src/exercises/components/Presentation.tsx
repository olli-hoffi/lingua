import { Button } from '../../ui/Button'
import { Instruction, MarkdownLite, PromptCard, SpeakButton, type ExerciseProps } from './shared'

export function Presentation({ assembled, lang, tts, disabled, onSubmit }: ExerciseProps) {
  if (assembled.topic) {
    const topic = assembled.topic
    return (
      <div className="space-y-5">
        <Instruction>New grammar</Instruction>
        <PromptCard>
          <h2 className="mb-3 text-xl font-bold">{topic.title}</h2>
          <MarkdownLite text={topic.explanationMd} />
          {topic.patterns.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {topic.patterns.map((p) => (
                <span key={p} className="rounded-full bg-accent-soft px-3 py-1 text-sm font-medium text-accent">
                  {p}
                </span>
              ))}
            </div>
          )}
        </PromptCard>
        <div className="space-y-2.5">
          {topic.examples.map((ex) => (
            <div key={ex.text} className="rounded-card bg-surface-2 p-3.5">
              <p className="font-medium">{ex.text}</p>
              <p className="text-sm text-ink-muted">{ex.translation}</p>
              {ex.note && <p className="mt-1 text-xs text-ink-faint">{ex.note}</p>}
            </div>
          ))}
        </div>
        <Button full disabled={disabled} onClick={() => onSubmit({ kind: 'continue' })}>
          Got it, quiz me
        </Button>
      </div>
    )
  }

  const lexeme = assembled.lexeme
  return (
    <div className="space-y-5">
      <Instruction>New word</Instruction>
      <PromptCard>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">{assembled.prompt}</h2>
            {lexeme?.ipa && <p className="mt-1 text-sm text-ink-faint">/{lexeme.ipa}/</p>}
            {assembled.hint && <p className="mt-1 text-sm text-ink-muted">{assembled.hint}</p>}
          </div>
          {tts && assembled.audioText && <SpeakButton text={assembled.audioText} lang={lang} />}
        </div>
        <p className="mt-4 text-xl">{lexeme?.translations.join(', ')}</p>
        {lexeme?.gender && (
          <p className="mt-1 text-sm text-ink-muted">{lexeme.gender === 'f' ? 'feminine' : 'masculine'}</p>
        )}
      </PromptCard>
      {assembled.sentence && (
        <div className="rounded-card bg-surface-2 p-3.5">
          <p className="font-medium">{assembled.sentence.text}</p>
          <p className="text-sm text-ink-muted">{assembled.sentence.translation}</p>
        </div>
      )}
      <Button full disabled={disabled} onClick={() => onSubmit({ kind: 'continue' })}>
        Continue
      </Button>
    </div>
  )
}

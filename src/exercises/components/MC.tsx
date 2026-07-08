import { ChoiceList, Instruction, PromptCard, SpeakButton, type ExerciseProps } from './shared'

export function MC({ assembled, lang, tts, disabled, onSubmit }: ExerciseProps) {
  return (
    <div className="space-y-5">
      <Instruction>{assembled.topic ? assembled.prompt : 'What does this mean?'}</Instruction>
      {!assembled.topic && (
        <PromptCard>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-3xl font-bold tracking-tight">{assembled.prompt}</h2>
            {tts && assembled.audioText && <SpeakButton text={assembled.audioText} lang={lang} />}
          </div>
        </PromptCard>
      )}
      <ChoiceList
        options={assembled.options ?? []}
        disabled={disabled}
        onChoose={(text) => onSubmit({ kind: 'choice', text })}
      />
    </div>
  )
}

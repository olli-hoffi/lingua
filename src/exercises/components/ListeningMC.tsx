import { ChoiceList, Instruction, PromptCard, SpeakButton, type ExerciseProps } from './shared'

export function ListeningMC({ assembled, lang, tts, disabled, onSubmit, resetTimer }: ExerciseProps) {
  return (
    <div className="space-y-5">
      {tts ? (
        <>
          <Instruction>Listen, then pick the meaning</Instruction>
          <div className="flex justify-center py-2">
            <SpeakButton
              large
              text={assembled.audioText ?? assembled.prompt}
              lang={lang}
              onEnded={resetTimer}
            />
          </div>
        </>
      ) : (
        <>
          <Instruction>
            No {lang === 'af' ? 'Afrikaans' : 'French'} voice on this device — read it instead
          </Instruction>
          <PromptCard>
            <h2 className="text-3xl font-bold tracking-tight">{assembled.prompt}</h2>
          </PromptCard>
        </>
      )}
      <ChoiceList
        options={assembled.options ?? []}
        disabled={disabled}
        onChoose={(text) => onSubmit({ kind: 'choice', text })}
      />
    </div>
  )
}

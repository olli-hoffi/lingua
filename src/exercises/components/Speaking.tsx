import { useRef, useState } from 'react'
import { Recorder } from '../../speech/recorder'
import { transcribeOnce } from '../../speech/stt'
import { Button } from '../../ui/Button'
import { Instruction, PromptCard, SpeakButton, type ExerciseProps } from './shared'

/**
 * Record-and-compare speaking practice (guardrail 9): record yourself, play
 * the model where TTS exists, self-assess. STT only ever displays text.
 */
export function Speaking({ assembled, lang, tts, disabled, onSubmit }: ExerciseProps) {
  const recorder = useRef<Recorder>(new Recorder())
  const [state, setState] = useState<'idle' | 'recording' | 'recorded' | 'unavailable'>('idle')
  const [audioUrl, setAudioUrl] = useState<string>()
  const [transcript, setTranscript] = useState<string>()

  const toggleRecording = async () => {
    try {
      if (state === 'recording') {
        const blob = await recorder.current.stop()
        setAudioUrl(URL.createObjectURL(blob))
        setState('recorded')
      } else {
        setTranscript(undefined)
        await recorder.current.start()
        setState('recording')
        // display-only enhancement; failures are silently ignored
        void transcribeOnce(lang).then((t) => setTranscript(t))
      }
    } catch {
      setState('unavailable')
    }
  }

  return (
    <div className="space-y-5">
      <Instruction>{assembled.instruction}</Instruction>
      <PromptCard>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xl font-semibold">{assembled.prompt}</p>
            {assembled.displayAnswer && (
              <p className="mt-1 text-sm text-ink-muted">{assembled.displayAnswer}</p>
            )}
          </div>
          {tts && assembled.audioText && <SpeakButton text={assembled.audioText} lang={lang} />}
        </div>
      </PromptCard>

      {state === 'unavailable' ? (
        <p className="rounded-card bg-warn-soft p-3.5 text-sm text-warn">
          No microphone access. Read the sentence out loud a few times instead, then continue.
        </p>
      ) : (
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => void toggleRecording()}
            className={`flex h-16 w-16 items-center justify-center rounded-full shadow-raised transition-colors ${
              state === 'recording' ? 'bg-danger text-white' : 'bg-accent text-on-accent'
            }`}
            aria-label={state === 'recording' ? 'Stop recording' : 'Start recording'}
          >
            {state === 'recording' ? (
              <span className="block h-5 w-5 rounded bg-white" />
            ) : (
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
                <path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 1 0-7 0v5A3.5 3.5 0 0 0 12 15Zm6-3.5a6 6 0 0 1-12 0H4a8 8 0 0 0 7 7.94V22h2v-2.56A8 8 0 0 0 20 11.5h-2Z" />
              </svg>
            )}
          </button>
          {audioUrl && state === 'recorded' && (
            <audio src={audioUrl} controls className="h-11 max-w-48" />
          )}
        </div>
      )}

      {transcript && (
        <p className="text-center text-sm text-ink-muted">Heard something like: “{transcript}”</p>
      )}

      {(state === 'recorded' || state === 'unavailable') && (
        <div className="space-y-2">
          <p className="text-center text-sm text-ink-muted">
            How close were you to the model? Be honest, this is just for you.
          </p>
          <Button full disabled={disabled} onClick={() => onSubmit({ kind: 'continue' })}>
            Done practicing
          </Button>
        </div>
      )}
    </div>
  )
}

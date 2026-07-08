import { useEffect, useRef, useState } from 'react'
import { getActiveSession } from '../db/repo'
import { EXERCISE_COMPONENTS } from '../exercises/registry'
import { DiffLine } from '../exercises/components/feedbackDiff'
import { answerCurrent, type AnswerPayload } from '../session/answer'
import { assembleExercise } from '../session/assemble'
import { detectCaps } from '../speech/caps'
import { useContent } from '../state/useContent'
import { useSessionStore } from '../state/sessionStore'
import { useUiStore } from '../state/uiStore'
import { Button } from '../ui/Button'

export function Session() {
  const lang = useUiStore((s) => s.activeLang)
  const setView = useUiStore((s) => s.setView)
  const store = useContent(lang)
  const { session, phase, outcome, start, showFeedback, advance, finish } = useSessionStore()
  const [tts, setTts] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const itemStartedAt = useRef<number>(Date.now())

  // rebuild play state from the Dexie session row (fresh start or resume)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const [active, caps] = await Promise.all([getActiveSession(lang), detectCaps(lang)])
      if (cancelled) return
      setTts(caps.tts)
      if (active && active.cursor < active.queue.length) start(active)
      else setView('home')
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang])

  useEffect(() => {
    itemStartedAt.current = Date.now()
  }, [session?.cursor, phase])

  if (!store || !session) return null

  const item = session.queue[session.cursor]
  if (!item) return null
  const assembled = assembleExercise(item, session.cursor, session, store)
  const Component = EXERCISE_COMPONENTS[item.exerciseType]
  const progress = session.cursor / session.queue.length

  const submit = async (payload: AnswerPayload) => {
    if (submitting) return
    setSubmitting(true)
    try {
      const responseMs = Math.max(0, Date.now() - itemStartedAt.current)
      const result = await answerCurrent(session, payload, responseMs, store, Date.now())
      const passthrough =
        payload.kind === 'continue' || payload.kind === 'flashcard'
      if (result.done) {
        finish(session.id)
        setView('summary')
      } else if (passthrough) {
        showFeedback(result)
        advance()
      } else {
        showFeedback(result)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const wasTyped = outcome && !outcome.correct && lastTypedAnswer.current

  return (
    <div className="flex h-full flex-col">
      <header
        className="flex items-center gap-3 px-4 pb-2"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.75rem)' }}
      >
        <button
          type="button"
          aria-label="Leave session"
          onClick={() => setView('home')}
          className="flex h-10 w-10 items-center justify-center rounded-full text-ink-faint active:bg-surface-2"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full rounded-full bg-accent transition-all duration-300"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
        <span className="text-sm font-medium text-ink-faint">
          {session.cursor + 1}/{session.queue.length}
        </span>
      </header>

      <div className="flex-1 overflow-y-auto px-5 pt-4 pb-40">
        <Component
          key={`${session.id}:${session.cursor}`}
          assembled={assembled}
          lang={lang}
          tts={tts}
          disabled={phase === 'feedback' || submitting}
          onSubmit={(payload) => {
            lastTypedAnswer.current = payload.kind === 'typed' ? payload.text : null
            void submit(payload)
          }}
          resetTimer={() => {
            itemStartedAt.current = Date.now()
          }}
        />
      </div>

      {phase === 'feedback' && outcome && (
        <div
          className={`fixed inset-x-0 bottom-0 mx-auto max-w-md rounded-t-card p-5 shadow-raised ${
            outcome.correct ? 'bg-success-soft' : 'bg-danger-soft'
          }`}
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1.25rem)' }}
        >
          <p className={`font-bold ${outcome.correct ? 'text-success' : 'text-danger'}`}>
            {outcome.correct
              ? outcome.tolerance === 'accent'
                ? 'Right, but watch the accents'
                : outcome.tolerance === 'typo'
                  ? 'Right, small typo in there'
                  : 'Correct'
              : 'Not quite'}
          </p>
          {wasTyped && (
            <div className="mt-1.5">
              <DiffLine expected={outcome.correctAnswer} actual={lastTypedAnswer.current ?? ''} />
            </div>
          )}
          {(!outcome.correct || outcome.tolerance === 'accent' || outcome.tolerance === 'typo') && (
            <p className="mt-1.5 text-[15px]">
              Answer: <strong>{outcome.correctAnswer}</strong>
            </p>
          )}
          {outcome.feedback && <p className="mt-1.5 text-sm text-ink-muted">{outcome.feedback}</p>}
          <Button
            full
            className="mt-4"
            variant={outcome.correct ? 'success' : 'primary'}
            onClick={() => advance()}
          >
            Continue
          </Button>
        </div>
      )}
    </div>
  )
}

// module-level ref: what the user last typed, for diff display in feedback
const lastTypedAnswer = { current: null as string | null }

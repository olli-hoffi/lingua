import type { InputHTMLAttributes, ReactNode } from 'react'
import type { Lang } from '../../content/types'
import type { AnswerPayload } from '../../session/answer'
import type { AssembledExercise } from '../../session/assemble'
import { speak } from '../../speech/tts'

export interface ExerciseProps {
  assembled: AssembledExercise
  lang: Lang
  tts: boolean
  disabled: boolean
  onSubmit: (payload: AnswerPayload) => void
  /** Restarts the response timer (listening comprehension: at audio end). */
  resetTimer: () => void
}

/** Answer input tuned for iOS: 16px+, no autocorrect/autocapitalize, upper half. */
export function AnswerInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      autoCapitalize="off"
      autoCorrect="off"
      autoComplete="off"
      spellCheck={false}
      enterKeyHint="done"
      className="w-full rounded-control border border-line bg-surface px-4 py-3.5 text-[17px] shadow-soft outline-none focus:border-accent"
      {...props}
    />
  )
}

export function PromptCard({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-surface p-5 shadow-soft">{children}</div>
  )
}

export function Instruction({ children }: { children: ReactNode }) {
  return <p className="text-sm font-medium text-ink-muted">{children}</p>
}

/** Tap-gated audio button (guardrail 7: speak only inside tap handlers). */
export function SpeakButton({
  text,
  lang,
  onEnded,
  large,
}: {
  text: string
  lang: Lang
  onEnded?: () => void
  large?: boolean
}) {
  return (
    <button
      type="button"
      aria-label="Play audio"
      onClick={() => {
        void speak(text, lang).then(() => onEnded?.())
      }}
      className={`flex items-center justify-center rounded-full bg-accent-soft text-accent active:opacity-80 ${
        large ? 'h-16 w-16' : 'h-11 w-11'
      }`}
    >
      <svg viewBox="0 0 24 24" className={large ? 'h-7 w-7' : 'h-5 w-5'} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5 6 9H3v6h3l5 4V5ZM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
      </svg>
    </button>
  )
}

/** Options list for all multiple-choice variants. */
export function ChoiceList({
  options,
  disabled,
  onChoose,
}: {
  options: string[]
  disabled: boolean
  onChoose: (text: string) => void
}) {
  return (
    <div className="space-y-2.5">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          disabled={disabled}
          onClick={() => onChoose(option)}
          className="w-full rounded-card border border-line bg-surface p-4 text-left text-[16px] font-medium shadow-soft transition-colors active:bg-accent-soft disabled:opacity-60"
        >
          {option}
        </button>
      ))}
    </div>
  )
}

/** Tiny markdown: paragraphs + **bold** + *italic*, nothing else. */
export function MarkdownLite({ text }: { text: string }) {
  const paragraphs = text.split(/\n\n+/)
  return (
    <div className="space-y-3">
      {paragraphs.map((p, i) => (
        <p key={i} className="leading-relaxed text-[15px]">
          {renderInline(p)}
        </p>
      ))}
    </div>
  )
}

function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = []
  const regex = /\*\*([^*]+)\*\*|\*([^*]+)\*/g
  let last = 0
  let match: RegExpExecArray | null
  let key = 0
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    if (match[1]) parts.push(<strong key={key++}>{match[1]}</strong>)
    else if (match[2]) parts.push(<em key={key++}>{match[2]}</em>)
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

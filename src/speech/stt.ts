import type { Lang } from '../content/types'

// Display-only enhancement (guardrail 9): a transcript may be SHOWN next to
// a recording, but it never grades anything. All errors are swallowed.

interface MinimalRecognition {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

const BCP47: Record<Lang, string> = { fr: 'fr-FR', af: 'af-ZA' }

/**
 * Listens once and resolves with a transcript, or undefined on any problem.
 * Never rejects; never used for scoring.
 */
export function transcribeOnce(lang: Lang, timeoutMs = 8000): Promise<string | undefined> {
  return new Promise((resolve) => {
    try {
      const globals = window as unknown as Record<string, unknown>
      const Impl = globals.SpeechRecognition ?? globals.webkitSpeechRecognition
      if (typeof Impl !== 'function') {
        resolve(undefined)
        return
      }
      const recognition = new (Impl as new () => MinimalRecognition)()
      recognition.lang = BCP47[lang]
      recognition.interimResults = false
      recognition.maxAlternatives = 1
      let settled = false
      const settle = (value: string | undefined) => {
        if (!settled) {
          settled = true
          resolve(value)
        }
      }
      recognition.onresult = (event) => settle(event.results[0]?.[0]?.transcript)
      recognition.onerror = () => settle(undefined)
      recognition.onend = () => settle(undefined)
      recognition.start()
      setTimeout(() => {
        try {
          recognition.stop()
        } catch {
          // already stopped
        }
        settle(undefined)
      }, timeoutMs)
    } catch {
      resolve(undefined)
    }
  })
}

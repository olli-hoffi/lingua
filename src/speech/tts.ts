import type { Lang } from '../content/types'
import { ttsVoiceFor } from './caps'

// Guardrail 7: every speak() call site sits inside a user tap handler.
// Nothing in this module fires audio on its own.

let warmedUp = false

/**
 * iOS gates audio behind a user gesture: call this from the first tap so
 * later speak() calls (still tap-driven) start instantly.
 */
export function warmUp(): void {
  if (warmedUp || typeof speechSynthesis === 'undefined') return
  const empty = new SpeechSynthesisUtterance('')
  empty.volume = 0
  speechSynthesis.speak(empty)
  warmedUp = true
}

/** Speaks text in the language's voice. Call only from tap handlers. */
export async function speak(text: string, lang: Lang, rate = 0.92): Promise<void> {
  if (typeof speechSynthesis === 'undefined') return
  const voice = await ttsVoiceFor(lang)
  if (!voice) return
  speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.voice = voice
  utterance.lang = voice.lang
  utterance.rate = rate
  return new Promise((resolve) => {
    utterance.onend = () => resolve()
    utterance.onerror = () => resolve()
    speechSynthesis.speak(utterance)
  })
}

/** Cancels speech when the app is backgrounded (iOS keeps talking otherwise). */
export function installVisibilityCancel(): void {
  if (typeof document === 'undefined' || typeof speechSynthesis === 'undefined') return
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') speechSynthesis.cancel()
  })
}

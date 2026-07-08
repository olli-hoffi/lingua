import type { Lang } from '../content/types'

export interface SpeechCaps {
  tts: boolean
  stt: boolean
  recording: boolean
}

const BCP47: Record<Lang, string> = { fr: 'fr', af: 'af' }

/**
 * iOS populates getVoices() asynchronously; poll up to 10 x 200ms before
 * concluding a language has no voice. French on iOS: TTS yes. Afrikaans: no —
 * and the UI must say so instead of failing silently.
 */
export async function ttsVoiceFor(lang: Lang): Promise<SpeechSynthesisVoice | undefined> {
  if (typeof speechSynthesis === 'undefined') return undefined
  for (let attempt = 0; attempt < 10; attempt++) {
    const voices = speechSynthesis.getVoices()
    if (voices.length > 0) {
      return voices.find((v) => v.lang.toLowerCase().startsWith(BCP47[lang]))
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  return undefined
}

export async function detectCaps(lang: Lang): Promise<SpeechCaps> {
  const tts = (await ttsVoiceFor(lang)) !== undefined

  const globals = (typeof window !== 'undefined' ? window : {}) as unknown as Record<string, unknown>
  const SpeechRecognitionImpl = globals.SpeechRecognition ?? globals.webkitSpeechRecognition
  const stt = typeof SpeechRecognitionImpl === 'function'

  const recording =
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined'

  return { tts, stt, recording }
}

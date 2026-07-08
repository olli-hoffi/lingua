import { useState } from 'react'
import type { Band, Lang } from '../content/types'
import { putProfile, putSetting } from '../db/repo'
import { useUiStore } from '../state/uiStore'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

type Step = 'install' | 'language' | 'level' | 'intensity'
type Level = 'beginner' | Band
type Intensity = 'casual' | 'serious' | 'intensive'

const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && (navigator as { standalone?: boolean }).standalone === true))

const LANGS: { lang: Lang; name: string; native: string; flag: string }[] = [
  { lang: 'fr', name: 'French', native: 'Français', flag: '🇫🇷' },
  { lang: 'af', name: 'Afrikaans', native: 'Afrikaans', flag: '🇿🇦' },
]

const LEVELS: { level: Level; title: string; detail: string }[] = [
  { level: 'beginner', title: 'Starting fresh', detail: 'First words, from zero' },
  { level: 'a1', title: 'A1', detail: 'I know some basics already' },
  { level: 'a2', title: 'A2', detail: 'Simple conversations work' },
  { level: 'b1', title: 'B1', detail: 'I get by, aiming higher' },
]

const INTENSITIES: { intensity: Intensity; title: string; detail: string }[] = [
  { intensity: 'casual', title: 'Casual', detail: '10 min, 4 new words a day' },
  { intensity: 'serious', title: 'Serious', detail: '25 min, 10 new words a day' },
  { intensity: 'intensive', title: 'Intensive', detail: '45 min, 18 new words a day' },
]

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M8 6l4-3 4 3M5 11v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9" />
    </svg>
  )
}

function PlusSquareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  )
}

interface Props {
  /** Set when adding a profile for a language that lacks one (skips install + language). */
  fixedLang?: Lang
}

export function Onboarding({ fixedLang }: Props) {
  const setView = useUiStore((s) => s.setView)
  const setLang = useUiStore((s) => s.setLang)
  const [step, setStep] = useState<Step>(fixedLang ? 'level' : isStandalone() ? 'language' : 'install')
  const [lang, setLangLocal] = useState<Lang>(fixedLang ?? 'fr')
  const [level, setLevel] = useState<Level>('beginner')

  const finish = async (intensity: Intensity) => {
    await putProfile({
      lang,
      startingLevel: level,
      intensity,
      createdAt: Date.now(),
      streakCount: 0,
      streakLastDay: '',
    })
    await putSetting('activeLang', lang)
    setLang(lang)
    // keep IndexedDB from being evicted under storage pressure
    try {
      await navigator.storage?.persist?.()
    } catch {
      // not available (http, old browser): nothing to do
    }
    setView('home')
  }

  return (
    <div className="flex min-h-full flex-col justify-center gap-6 px-6 py-10">
      {step === 'install' && (
        <>
          <header className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">Lingua</h1>
            <p className="text-ink-muted">
              One step before you start: install Lingua on your home screen. iPhones keep
              browser-tab data and app data separate, so installing first means your progress
              lives in the right place from day one.
            </p>
          </header>
          <Card className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-control bg-accent-soft text-accent">
                <ShareIcon />
              </span>
              <p className="text-[15px]">
                Tap the <strong>Share</strong> button in Safari's toolbar
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-control bg-accent-soft text-accent">
                <PlusSquareIcon />
              </span>
              <p className="text-[15px]">
                Choose <strong>Add to Home Screen</strong>, then open Lingua from there
              </p>
            </div>
          </Card>
          <div className="space-y-3">
            <Button full onClick={() => setStep('language')}>
              I opened it from my home screen
            </Button>
            <Button full variant="ghost" onClick={() => setStep('language')}>
              Continue here anyway (progress stays in this browser)
            </Button>
          </div>
        </>
      )}

      {step === 'language' && (
        <>
          <header className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">Which language first?</h1>
            <p className="text-ink-muted">You can switch anytime; progress is kept per language.</p>
          </header>
          <div className="space-y-3">
            {LANGS.map((l) => (
              <button
                key={l.lang}
                type="button"
                onClick={() => {
                  setLangLocal(l.lang)
                  setStep('level')
                }}
                className="flex w-full items-center gap-4 rounded-card border border-line bg-surface p-4 text-left shadow-soft active:bg-surface-2"
              >
                <span className="text-3xl">{l.flag}</span>
                <span>
                  <span className="block font-semibold">{l.name}</span>
                  <span className="block text-sm text-ink-muted">{l.native}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'level' && (
        <>
          <header className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">Where are you now?</h1>
            <p className="text-ink-muted">This only sets your starting point.</p>
          </header>
          <div className="space-y-3">
            {LEVELS.map((l) => (
              <button
                key={l.level}
                type="button"
                onClick={() => {
                  setLevel(l.level)
                  setStep('intensity')
                }}
                className="w-full rounded-card border border-line bg-surface p-4 text-left shadow-soft active:bg-surface-2"
              >
                <span className="block font-semibold">{l.title}</span>
                <span className="block text-sm text-ink-muted">{l.detail}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'intensity' && (
        <>
          <header className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight">How hard do you want to go?</h1>
            <p className="text-ink-muted">You can change this later in Settings.</p>
          </header>
          <div className="space-y-3">
            {INTENSITIES.map((i) => (
              <button
                key={i.intensity}
                type="button"
                onClick={() => void finish(i.intensity)}
                className="w-full rounded-card border border-line bg-surface p-4 text-left shadow-soft active:bg-surface-2"
              >
                <span className="block font-semibold">{i.title}</span>
                <span className="block text-sm text-ink-muted">{i.detail}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import type { Lang } from '../content/types'
import { db } from '../db/db'
import { exportData, importData, validateExportFile } from '../db/exportImport'
import { getSetting, putProfile, putSetting } from '../db/repo'
import { detectCaps } from '../speech/caps'
import { speak, warmUp } from '../speech/tts'
import { useUiStore, type Theme } from '../state/uiStore'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

type Intensity = 'casual' | 'serious' | 'intensive'

export function Settings() {
  const lang = useUiStore((s) => s.activeLang)
  const theme = useUiStore((s) => s.theme)
  const setLang = useUiStore((s) => s.setLang)
  const setTheme = useUiStore((s) => s.setTheme)
  const fileInput = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string>()
  const [voiceNote, setVoiceNote] = useState<string>()

  const profile = useLiveQuery(() => db.profiles.get(lang), [lang])

  const switchLang = async (next: Lang) => {
    await putSetting('activeLang', next)
    setLang(next)
  }

  const switchTheme = async (next: Theme) => {
    await putSetting('theme', next)
    setTheme(next)
  }

  const switchIntensity = async (intensity: Intensity) => {
    if (profile) await putProfile({ ...profile, intensity })
  }

  const doExport = async () => {
    const file = await exportData(Date.now())
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lingua-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMessage('Backup downloaded. Keep it somewhere safe.')
  }

  const doImport = async (file: File) => {
    try {
      const parsed: unknown = JSON.parse(await file.text())
      if (!validateExportFile(parsed)) {
        setMessage('That file is not a Lingua backup.')
        return
      }
      const ok = window.confirm(
        'Importing replaces ALL current progress with the backup. Continue?',
      )
      if (!ok) return
      await importData(parsed)
      const activeLang = await getSetting<Lang>('activeLang')
      if (activeLang) setLang(activeLang)
      setMessage('Backup restored.')
    } catch {
      setMessage('Could not read that file.')
    }
  }

  const loadDemo = async () => {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}demo-data.json`)
      if (!res.ok) throw new Error(String(res.status))
      const parsed: unknown = await res.json()
      if (!validateExportFile(parsed)) throw new Error('invalid')
      const ok = window.confirm(
        'Demo data replaces ALL current progress with 60 days of sample history. Continue?',
      )
      if (!ok) return
      await importData(parsed)
      const activeLang = await getSetting<Lang>('activeLang')
      if (activeLang) setLang(activeLang)
      setMessage('Demo data loaded. Have a look at the Progress tab.')
    } catch {
      setMessage('Demo data is not available in this build.')
    }
  }

  const voiceCheck = async () => {
    warmUp()
    const caps = await detectCaps(lang)
    if (caps.tts) {
      setVoiceNote('Voice found. You should hear a sample now.')
      await speak(lang === 'fr' ? 'Bonjour, je suis Lingua.' : 'Hallo, ek is Lingua.', lang)
    } else {
      setVoiceNote(
        lang === 'af'
          ? 'No Afrikaans voice on this device. Listening exercises switch to reading mode.'
          : 'No French voice found on this device. Listening exercises switch to reading mode.',
      )
    }
  }

  return (
    <div className="space-y-5 px-5 pt-8 pb-6">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>

      <Card className="space-y-3">
        <h2 className="font-semibold">Language</h2>
        <Segmented
          options={[
            { value: 'fr', label: 'French' },
            { value: 'af', label: 'Afrikaans' },
          ]}
          value={lang}
          onChange={(v) => void switchLang(v)}
        />
        <p className="text-xs text-ink-faint">Progress is kept separately per language.</p>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Theme</h2>
        <Segmented
          options={[
            { value: 'system', label: 'Auto' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          value={theme}
          onChange={(v) => void switchTheme(v)}
        />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Daily intensity</h2>
        <Segmented
          options={[
            { value: 'casual', label: '10 min' },
            { value: 'serious', label: '25 min' },
            { value: 'intensive', label: '45 min' },
          ]}
          value={profile?.intensity ?? 'serious'}
          onChange={(v) => void switchIntensity(v)}
        />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Audio</h2>
        <Button variant="secondary" full onClick={() => void voiceCheck()}>
          Test the {lang === 'fr' ? 'French' : 'Afrikaans'} voice
        </Button>
        {voiceNote && <p className="text-sm text-ink-muted">{voiceNote}</p>}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Your data</h2>
        <p className="text-sm text-ink-muted">
          Everything lives on this device. Export regularly; it is the only backup, and the only
          way to move progress to a new phone or into the installed app.
        </p>
        <Button variant="secondary" full onClick={() => void doExport()}>
          Export backup
        </Button>
        <Button variant="secondary" full onClick={() => fileInput.current?.click()}>
          Import backup
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void doImport(file)
            e.target.value = ''
          }}
        />
        <Button variant="ghost" full onClick={() => void loadDemo()}>
          Load demo data
        </Button>
        {message && <p className="text-sm text-ink-muted">{message}</p>}
      </Card>
    </div>
  )
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="flex rounded-control bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`min-h-10 flex-1 rounded-[10px] text-sm font-semibold transition-colors ${
            value === o.value ? 'bg-surface text-ink shadow-soft' : 'text-ink-muted'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

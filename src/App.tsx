import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import type { Lang } from './content/types'
import { db } from './db/db'
import { installVisibilityCancel } from './speech/tts'
import { useUiStore, type Theme } from './state/uiStore'
import { TabBar } from './ui/TabBar'
import { UpdateToast } from './ui/UpdateToast'
import { Home } from './views/Home'
import { Onboarding } from './views/Onboarding'
import { Session } from './views/Session'
import { Summary } from './views/Summary'
import { Analytics } from './views/Analytics'
import { Grammar } from './views/Grammar'
import { Library } from './views/Library'
import { Settings } from './views/Settings'

function useThemeClass() {
  const theme = useUiStore((s) => s.theme)
  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      root.classList.toggle('dark', dark)
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}

/** One-time boot: hydrate persisted prefs into the UI store, install handlers. */
function useBoot() {
  const setLang = useUiStore((s) => s.setLang)
  const setTheme = useUiStore((s) => s.setTheme)
  useEffect(() => {
    installVisibilityCancel()
    void (async () => {
      const [lang, theme] = await Promise.all([
        db.settings.get('activeLang'),
        db.settings.get('theme'),
      ])
      if (lang?.value) setLang(lang.value as Lang)
      if (theme?.value) setTheme(theme.value as Theme)
    })()
  }, [setLang, setTheme])
}

export default function App() {
  const view = useUiStore((s) => s.view)
  const activeLang = useUiStore((s) => s.activeLang)
  useThemeClass()
  useBoot()

  const profile = useLiveQuery(() => db.profiles.get(activeLang), [activeLang])
  const profileCount = useLiveQuery(() => db.profiles.count(), [])

  const booting = profileCount === undefined
  const needsOnboarding = !booting && (profileCount === 0 || !profile)

  const fullScreen = needsOnboarding || view === 'session'

  return (
    <div className="mx-auto flex max-w-md flex-col" style={{ height: '100dvh' }}>
      <UpdateToast />
      <main className={`flex-1 overflow-y-auto ${fullScreen ? '' : 'pb-20'}`}>
        {booting && null}
        {needsOnboarding && !booting && (
          <Onboarding fixedLang={profileCount === 0 ? undefined : activeLang} />
        )}
        {!needsOnboarding && !booting && (
          <>
            {view === 'onboarding' && <Home />}
            {view === 'home' && <Home />}
            {view === 'session' && <Session />}
            {view === 'summary' && <Summary />}
            {view === 'library' && <Library />}
            {view === 'grammar' && <Grammar />}
            {view === 'analytics' && <Analytics />}
            {view === 'settings' && <Settings />}
          </>
        )}
      </main>
      {!fullScreen && !booting && <TabBar />}
    </div>
  )
}

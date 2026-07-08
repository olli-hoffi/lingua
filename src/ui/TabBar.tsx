import { useUiStore, type View } from '../state/uiStore'

const TABS: { view: View; label: string; icon: string }[] = [
  {
    view: 'home',
    label: 'Home',
    icon: 'M3 10.5 12 3l9 7.5M5.5 8.8V20a1 1 0 0 0 1 1H9.5v-6h5v6H17.5a1 1 0 0 0 1-1V8.8',
  },
  {
    view: 'library',
    label: 'Library',
    icon: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15Z',
  },
  {
    view: 'analytics',
    label: 'Progress',
    icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  },
  {
    view: 'settings',
    label: 'Settings',
    icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.06-.4.1-.8.1-1.2Z',
  },
]

export function TabBar() {
  const view = useUiStore((s) => s.view)
  const setView = useUiStore((s) => s.setView)

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 backdrop-blur-md"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex max-w-md items-stretch justify-around">
        {TABS.map((tab) => {
          const active = view === tab.view
          return (
            <button
              key={tab.view}
              type="button"
              onClick={() => setView(tab.view)}
              className={`flex min-h-14 min-w-16 flex-col items-center justify-center gap-0.5 px-2 pt-1.5 pb-1 transition-colors ${
                active ? 'text-accent' : 'text-ink-faint'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={tab.icon} />
              </svg>
              <span className="text-[11px] font-medium">{tab.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

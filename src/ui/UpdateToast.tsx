import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './Button'

/**
 * registerType is 'prompt' (autoUpdate can reload mid-session): when a new
 * service worker is waiting, offer the update instead of forcing it.
 */
export function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true })

  if (!needRefresh) return null

  return (
    <div
      className="fixed inset-x-4 z-50 mx-auto max-w-md rounded-card border border-line bg-surface p-4 shadow-raised"
      style={{ top: 'calc(env(safe-area-inset-top) + 0.75rem)' }}
    >
      <p className="font-semibold">Update ready</p>
      <p className="mt-0.5 text-sm text-ink-muted">
        A new version of Lingua is waiting. Reload whenever it suits you.
      </p>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" onClick={() => void updateServiceWorker(true)}>
          Reload now
        </Button>
        <Button variant="secondary" className="flex-1" onClick={() => setNeedRefresh(false)}>
          Later
        </Button>
      </div>
    </div>
  )
}

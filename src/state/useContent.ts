import { useEffect, useState } from 'react'
import type { Lang } from '../content/types'
import type { ContentStore } from '../content/store'
import { loadLanguage } from '../content/loader'

/** Loads (and caches) the active language's ContentStore. */
export function useContent(lang: Lang): ContentStore | undefined {
  const [store, setStore] = useState<ContentStore>()
  useEffect(() => {
    let cancelled = false
    setStore(undefined)
    loadLanguage(lang).then((s) => {
      if (!cancelled) setStore(s)
    })
    return () => {
      cancelled = true
    }
  }, [lang])
  return store
}

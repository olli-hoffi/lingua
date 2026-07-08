import type { ContentPack, GrammarTopic, Lang } from './types'
import { ContentStore } from './store'

// Packs ship as lazily loaded build chunks: the service worker precaches
// them, and only the active language's JSON is parsed at runtime.
const modules = import.meta.glob('../../content/packs/*/*.json')

const cache = new Map<Lang, Promise<ContentStore>>()

export function loadLanguage(lang: Lang): Promise<ContentStore> {
  let pending = cache.get(lang)
  if (!pending) {
    pending = load(lang)
    cache.set(lang, pending)
  }
  return pending
}

async function load(lang: Lang): Promise<ContentStore> {
  const packs: ContentPack[] = []
  let grammar: GrammarTopic[] = []
  for (const [path, loadModule] of Object.entries(modules)) {
    if (!path.includes(`/packs/${lang}/`)) continue
    const mod = (await loadModule()) as { default: unknown }
    if (path.endsWith('/grammar.json')) grammar = mod.default as GrammarTopic[]
    else packs.push(mod.default as ContentPack)
  }
  if (packs.length === 0) throw new Error(`no content packs bundled for "${lang}"`)
  return new ContentStore(packs, grammar)
}

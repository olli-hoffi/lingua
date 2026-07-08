import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import type { CardRow } from '../db/schema'
import { lexemeKnowledge } from '../srs/mastery'
import { useContent } from '../state/useContent'
import { useUiStore } from '../state/uiStore'
import { normalizeAnswer } from '../lib/normalize'

export function Library() {
  const lang = useUiStore((s) => s.activeLang)
  const openGrammarTopic = useUiStore((s) => s.openGrammarTopic)
  const store = useContent(lang)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<'vocab' | 'grammar'>('vocab')

  const cards = useLiveQuery(
    () => db.cards.where('[lang+state]').between([lang, -1], [lang, 4]).toArray(),
    [lang],
  )

  if (!store || !cards) return <p className="px-5 pt-10 text-center text-ink-faint">Loading…</p>

  const cardsByItem = new Map<string, CardRow[]>()
  for (const c of cards) {
    const list = cardsByItem.get(c.itemId) ?? []
    list.push(c)
    cardsByItem.set(c.itemId, list)
  }

  const q = normalizeAnswer(query)
  const lexemes = store
    .lexemesByFreq()
    .filter(
      (l) =>
        q.length === 0 ||
        normalizeAnswer(l.lemma).includes(q) ||
        l.translations.some((t) => normalizeAnswer(t).includes(q)),
    )
  const topics = store
    .allGrammar()
    .filter((t) => q.length === 0 || normalizeAnswer(t.title).includes(q))

  return (
    <div className="space-y-4 px-5 pt-8 pb-6">
      <h1 className="text-2xl font-bold tracking-tight">Library</h1>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search words or grammar"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className="w-full rounded-control border border-line bg-surface px-4 py-3 text-[16px] shadow-soft outline-none focus:border-accent"
      />

      <div className="flex gap-2">
        {(['vocab', 'grammar'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              tab === t ? 'bg-accent text-on-accent' : 'bg-surface-2 text-ink-muted'
            }`}
          >
            {t === 'vocab' ? `Words (${lexemes.length})` : `Grammar (${topics.length})`}
          </button>
        ))}
      </div>

      {tab === 'vocab' ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface px-4 shadow-soft">
          {lexemes.map((lexeme) => {
            const own = cardsByItem.get(lexeme.id) ?? []
            const k = lexemeKnowledge(own)
            const leech = own.some((c) => c.leech)
            return (
              <li key={lexeme.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium">
                    {lexeme.lemma}
                    {leech && <span className="ml-2 rounded bg-danger-soft px-1.5 py-0.5 text-[10px] font-semibold text-danger">tricky</span>}
                  </p>
                  <p className="text-sm text-ink-muted">{lexeme.translations[0]}</p>
                </div>
                <KnowledgeDots k={k} />
              </li>
            )
          })}
          {lexemes.length === 0 && <li className="py-4 text-sm text-ink-faint">No matches.</li>}
        </ul>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface px-4 shadow-soft">
          {topics.map((topic) => (
            <li key={topic.id}>
              <button
                type="button"
                onClick={() => openGrammarTopic(topic.id)}
                className="flex w-full items-center justify-between py-3 text-left"
              >
                <div>
                  <p className="font-medium">{topic.title}</p>
                  <p className="text-sm text-ink-muted">{topic.cefr.toUpperCase()}</p>
                </div>
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-ink-faint" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </button>
            </li>
          ))}
          {topics.length === 0 && <li className="py-4 text-sm text-ink-faint">No matches.</li>}
        </ul>
      )}
    </div>
  )
}

function KnowledgeDots({ k }: { k: 0 | 0.25 | 0.5 | 1 }) {
  const filled = k === 0 ? 0 : k === 0.25 ? 1 : k === 0.5 ? 2 : 3
  const label = k === 0 ? 'new' : k === 0.25 ? 'seen' : k === 0.5 ? 'known' : 'mastered'
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-ink-faint">{label}</span>
      <div className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={`h-2 w-2 rounded-full ${i < filled ? 'bg-accent' : 'bg-surface-2'}`}
          />
        ))}
      </div>
    </div>
  )
}

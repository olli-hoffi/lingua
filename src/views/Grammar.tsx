import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { cardId } from '../lib/ids'
import { MarkdownLite } from '../exercises/components/shared'
import { PREREQ_STABILITY } from '../srs/config'
import { useContent } from '../state/useContent'
import { useUiStore } from '../state/uiStore'
import { Card } from '../ui/Card'

export function Grammar() {
  const lang = useUiStore((s) => s.activeLang)
  const topicId = useUiStore((s) => s.grammarTopicId)
  const setView = useUiStore((s) => s.setView)
  const store = useContent(lang)

  const card = useLiveQuery(
    () => (topicId ? db.cards.get(cardId(lang, topicId, 'grammar')) : undefined),
    [lang, topicId],
  )
  const prereqCards = useLiveQuery(
    () => db.cards.where('[lang+cardType]').equals([lang, 'grammar']).toArray(),
    [lang],
  )

  if (!store || !topicId) return null
  const topic = store.grammarById(topicId)
  if (!topic) return null

  const prereqStability = new Map((prereqCards ?? []).map((c) => [c.itemId, c.stability]))
  const missingPrereqs = topic.prereqIds.filter(
    (pid) => (prereqStability.get(pid) ?? 0) < PREREQ_STABILITY,
  )

  const status = card
    ? card.stability >= 21
      ? 'solid'
      : 'learning'
    : missingPrereqs.length > 0
      ? 'locked'
      : 'ready'

  return (
    <div className="space-y-4 px-5 pt-6 pb-6">
      <button
        type="button"
        onClick={() => setView('library')}
        className="flex items-center gap-1 text-sm font-medium text-accent"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 6-6 6 6 6" />
        </svg>
        Library
      </button>

      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{topic.title}</h1>
          <p className="text-sm text-ink-muted">{topic.cefr.toUpperCase()}</p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            status === 'solid'
              ? 'bg-success-soft text-success'
              : status === 'learning'
                ? 'bg-accent-soft text-accent'
                : status === 'ready'
                  ? 'bg-warn-soft text-warn'
                  : 'bg-surface-2 text-ink-faint'
          }`}
        >
          {status === 'solid' ? 'solid' : status === 'learning' ? 'learning' : status === 'ready' ? 'up next' : 'locked'}
        </span>
      </header>

      {status === 'locked' && (
        <Card>
          <p className="text-sm text-ink-muted">
            Unlocks after:{' '}
            {missingPrereqs.map((pid) => store.grammarById(pid)?.title ?? pid).join(', ')}
          </p>
        </Card>
      )}

      <Card>
        <MarkdownLite text={topic.explanationMd} />
        {topic.patterns.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {topic.patterns.map((p) => (
              <span key={p} className="rounded-full bg-accent-soft px-3 py-1 text-sm font-medium text-accent">
                {p}
              </span>
            ))}
          </div>
        )}
      </Card>

      <div className="space-y-2.5">
        {topic.examples.map((ex) => (
          <div key={ex.text} className="rounded-card bg-surface-2 p-3.5">
            <p className="font-medium">{ex.text}</p>
            <p className="text-sm text-ink-muted">{ex.translation}</p>
            {ex.note && <p className="mt-1 text-xs text-ink-faint">{ex.note}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}

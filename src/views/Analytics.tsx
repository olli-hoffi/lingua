import { useLiveQuery } from 'dexie-react-hooks'
import {
  accuracyBySkill,
  consistencyCalendar,
  responseTimes,
  retentionByBand,
  weakTopics,
  weakWords,
} from '../analytics/compute'
import { estimateCefr } from '../analytics/cefrEstimate'
import { BAND_CAN_DOS } from '../content/cefr'
import type { Band } from '../content/types'
import { db } from '../db/db'
import { useContent } from '../state/useContent'
import { useUiStore } from '../state/uiStore'
import { Card } from '../ui/Card'
import { Bars } from '../ui/charts/Bars'
import { Heatmap } from '../ui/charts/Heatmap'

const MAX_TS = Number.MAX_SAFE_INTEGER

export function Analytics() {
  const lang = useUiStore((s) => s.activeLang)
  const openGrammarTopic = useUiStore((s) => s.openGrammarTopic)
  const store = useContent(lang)
  const now = Date.now()

  const cards = useLiveQuery(
    () => db.cards.where('[lang+state]').between([lang, -1], [lang, 4]).toArray(),
    [lang],
  )
  const logs = useLiveQuery(
    () => db.reviewLog.where('[lang+ts]').between([lang, 0], [lang, MAX_TS]).toArray(),
    [lang],
  )
  const dayStats = useLiveQuery(
    () => db.dayStats.where('[lang+day]').between([lang, ''], [lang, '￿']).toArray(),
    [lang],
  )

  if (!store || !cards || !logs || !dayStats) {
    return <p className="px-5 pt-10 text-center text-ink-faint">Loading…</p>
  }

  const estimate = estimateCefr(cards, logs, store, now)
  const bySkill = accuracyBySkill(logs)
  const retention = retentionByBand(logs, store, now)
  const weak = weakWords(cards, store, 8)
  const topics = weakTopics(logs, store)
  const calendar = consistencyCalendar(dayStats, now)
  const times = responseTimes(logs)

  const skillLabels: Record<string, string> = {
    recognition: 'Reading',
    production: 'Writing it',
    listening: 'Listening',
    grammar: 'Grammar',
  }

  return (
    <div className="space-y-5 px-5 pt-8 pb-6">
      <h1 className="text-2xl font-bold tracking-tight">Progress</h1>

      <Card>
        <p className="text-sm font-medium text-ink-muted">Estimated level</p>
        <p className="mt-1 text-3xl font-bold">
          ~ {estimate.level}
          {estimate.nextBand && (
            <span className="ml-2 text-base font-medium text-ink-muted">
              {estimate.pctToNext}% toward {estimate.nextBand}
            </span>
          )}
        </p>
        <p className="mt-1 text-xs text-ink-faint">
          based on loaded content{lang === 'af' ? ' (CEFR-aligned, self-assessed)' : ''}
        </p>
        {estimate.nextBand && (
          <p className="mt-3 text-sm text-ink-muted">
            At {estimate.nextBand} you can {BAND_CAN_DOS[lang][estimate.nextBand.toLowerCase() as Band]}.
          </p>
        )}
        <p className="mt-3 text-sm">
          Path to B2: <strong>{estimate.pathToB2}</strong>
        </p>
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Accuracy by skill</h2>
        <Bars
          data={Object.entries(bySkill).map(([skill, bucket]) => ({
            label: skillLabels[skill] ?? skill,
            value: bucket.accuracy,
            detail: `${bucket.total} answers`,
          }))}
        />
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Retention by level</h2>
        <Bars
          data={Object.entries(retention).map(([band, bucket]) => ({
            label: band.toUpperCase(),
            value: bucket.accuracy,
            detail: `${bucket.total} reviews (30 days)`,
          }))}
        />
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Consistency</h2>
        <Heatmap days={calendar} />
      </Card>

      {weak.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold">Weak words</h2>
          <ul className="divide-y divide-line">
            {weak.map((w) => (
              <li key={w.itemId} className="flex items-baseline justify-between py-2">
                <span>
                  <span className="font-medium">{w.lemma}</span>
                  <span className="ml-2 text-sm text-ink-muted">{w.translation}</span>
                </span>
                <span className="text-xs text-danger">
                  {w.reason === 'leech' ? 'keeps slipping' : w.reason === 'lapses' ? `${w.lapses} lapses` : 'fragile'}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {topics.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold">Weak grammar</h2>
          <ul className="divide-y divide-line">
            {topics.map((t) => (
              <li key={t.topicId}>
                <button
                  type="button"
                  onClick={() => openGrammarTopic(t.topicId)}
                  className="flex w-full items-baseline justify-between py-2 text-left"
                >
                  <span className="font-medium">{t.title}</span>
                  <span className="text-xs text-danger">{Math.round(t.accuracy * 100)}% lately</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-semibold">Response times</h2>
        <ul className="space-y-1.5 text-sm">
          {Object.entries(times).map(([type, t]) => (
            <li key={type} className="flex justify-between">
              <span className="text-ink-muted">{type}</span>
              <span className="font-medium">{(t.meanMs / 1000).toFixed(1)}s</span>
            </li>
          ))}
          {Object.keys(times).length === 0 && <li className="text-ink-faint">No answers yet.</li>}
        </ul>
      </Card>
    </div>
  )
}

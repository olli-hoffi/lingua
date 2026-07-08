import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { estimateCefr } from '../analytics/cefrEstimate'
import { nextBestAction } from '../analytics/nextActions'
import { db } from '../db/db'
import { dayKey } from '../lib/dates'
import { AVG_REVIEW_SECONDS, INTENSITY, REVIEW_BUDGET_SHARE } from '../srs/config'
import { generateSession } from '../session/planner'
import { resumableSession } from '../session/answer'
import { detectCaps } from '../speech/caps'
import { warmUp } from '../speech/tts'
import { useContent } from '../state/useContent'
import { useUiStore } from '../state/uiStore'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { ProgressRing } from '../ui/ProgressRing'

export function Home() {
  const lang = useUiStore((s) => s.activeLang)
  const setView = useUiStore((s) => s.setView)
  const store = useContent(lang)
  const [starting, setStarting] = useState(false)
  const now = Date.now()

  const profile = useLiveQuery(() => db.profiles.get(lang), [lang])
  const dueCount = useLiveQuery(
    async () =>
      (
        await db.cards.where('[lang+due]').between([lang, 0], [lang, now], true, true).toArray()
      ).filter((c) => !c.suspended && !c.orphaned).length,
    [lang],
  )
  const wordsLearned = useLiveQuery(
    async () => (await db.cards.where('[lang+cardType]').equals([lang, 'recognition']).toArray()).length,
    [lang],
  )
  const leeches = useLiveQuery(
    async () =>
      (await db.cards.where('[lang+state]').between([lang, -1], [lang, 4]).toArray()).filter(
        (c) => c.leech && !c.orphaned,
      ).length,
    [lang],
  )
  const todayStats = useLiveQuery(() => db.dayStats.get([lang, dayKey(now)]), [lang])
  const allCards = useLiveQuery(
    () => db.cards.where('[lang+state]').between([lang, -1], [lang, 4]).toArray(),
    [lang],
  )
  const allLogs = useLiveQuery(
    () => db.reviewLog.where('[lang+ts]').between([lang, 0], [lang, Number.MAX_SAFE_INTEGER]).toArray(),
    [lang],
  )
  const activeSession = useLiveQuery(
    async () => {
      const sessions = await db.sessions.where('[lang+status]').equals([lang, 'active']).toArray()
      return sessions.sort((a, b) => b.startedAt - a.startedAt)[0]
    },
    [lang],
  )

  const totalLexemes = store?.counts.lexemes ?? 0
  const resumable =
    activeSession &&
    now - activeSession.startedAt < 2 * 60 * 60 * 1000 &&
    activeSession.cursor < activeSession.queue.length

  const startSession = async () => {
    if (!store || starting) return
    setStarting(true)
    try {
      warmUp() // first tap unlocks iOS audio for the whole session
      const startNow = Date.now()
      const resume = await resumableSession(lang, startNow)
      if (!resume) {
        const caps = await detectCaps(lang)
        await generateSession(lang, startNow, store, caps.tts)
      }
      setView('session')
    } finally {
      setStarting(false)
    }
  }

  const langName = lang === 'fr' ? 'French' : 'Afrikaans'
  const estimate =
    store && allCards && allLogs ? estimateCefr(allCards, allLogs, store, now) : undefined
  const capacity = profile
    ? Math.floor((INTENSITY[profile.intensity].budgetMin * 60 * REVIEW_BUDGET_SHARE) / AVG_REVIEW_SECONDS)
    : 80
  const action = nextBestAction({
    dueCount: dueCount ?? 0,
    reviewCapacity: capacity,
    leechCount: leeches ?? 0,
    sessionsToday: (todayStats?.reviews ?? 0) > 0 ? 1 : 0,
    streakCount: profile?.streakCount ?? 0,
  })

  return (
    <div className="space-y-5 px-5 pt-8 pb-6">
      <header className="flex items-end justify-between">
        <div>
          <p className="text-sm font-medium text-ink-muted">{langName}</p>
          <h1 className="text-2xl font-bold tracking-tight">
            {profile ? greeting(profile.streakCount) : 'Welcome'}
          </h1>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-warn-soft px-3 py-1.5">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-warn" fill="currentColor">
            <path d="M13.5 2s.7 2.7-1.2 5.2C10.6 9.4 8 10.5 8 14a4.5 4.5 0 0 0 9 0c0-1.3-.5-2.5-1.2-3.4-.4 1-1.3 1.9-2.3 1.9.8-2.7-.1-6.6 0-10.5Z" />
          </svg>
          <span className="text-sm font-semibold text-warn">{profile?.streakCount ?? 0}</span>
        </div>
      </header>

      <Card className="flex items-center gap-5">
        <ProgressRing value={todayGoalProgress(todayStats?.timeMs ?? 0, profile?.intensity)}>
          <div className="text-center">
            <div className="text-xl font-bold">{dueCount ?? 0}</div>
            <div className="text-[11px] text-ink-muted">due</div>
          </div>
        </ProgressRing>
        <div className="flex-1 space-y-1">
          <h2 className="font-semibold">Today's queue</h2>
          <p className="text-sm text-ink-muted">
            {dueCount === 0
              ? 'No reviews waiting. New words are ready when you are.'
              : `${dueCount} review${dueCount === 1 ? '' : 's'} waiting for you.`}
          </p>
          <Button full disabled={!store || starting} onClick={() => void startSession()}>
            {starting ? 'Preparing…' : resumable ? 'Resume session' : 'Start session'}
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <p className="text-2xl font-bold">{wordsLearned ?? 0}</p>
          <p className="text-sm text-ink-muted">of {totalLexemes} words met</p>
        </Card>
        <Card>
          <p className="text-2xl font-bold">{todayStats?.reviews ?? 0}</p>
          <p className="text-sm text-ink-muted">reviews done today</p>
        </Card>
      </div>

      {estimate && (
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-ink-muted">Estimated level</p>
            <p className="text-xl font-bold">
              ~ {estimate.level}
              {estimate.nextBand && (
                <span className="ml-2 text-sm font-medium text-ink-muted">
                  {estimate.pctToNext}% toward {estimate.nextBand}
                </span>
              )}
            </p>
          </div>
          <Button variant="ghost" onClick={() => setView('analytics')}>
            Details
          </Button>
        </Card>
      )}

      <Card>
        <p className="text-sm font-medium text-ink-muted">Next best move</p>
        <p className="font-semibold">{action.title}</p>
        <p className="mt-0.5 text-sm text-ink-muted">{action.detail}</p>
      </Card>

      {leeches !== undefined && leeches > 0 && (
        <Card className="flex items-center justify-between">
          <div>
            <p className="font-semibold">{leeches} stubborn {leeches === 1 ? 'word' : 'words'}</p>
            <p className="text-sm text-ink-muted">These keep slipping; the library lists them.</p>
          </div>
          <Button variant="ghost" onClick={() => setView('library')}>
            View
          </Button>
        </Card>
      )}
    </div>
  )
}

function greeting(streak: number): string {
  if (streak === 0) return 'Ready when you are'
  if (streak === 1) return 'Day one done'
  return `${streak} days strong`
}

function todayGoalProgress(timeMs: number, intensity?: 'casual' | 'serious' | 'intensive'): number {
  const budgetMin = intensity === 'casual' ? 10 : intensity === 'intensive' ? 45 : 25
  return timeMs / (budgetMin * 60 * 1000)
}

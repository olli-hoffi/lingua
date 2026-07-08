import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { useSessionStore } from '../state/sessionStore'
import { useUiStore } from '../state/uiStore'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { ProgressRing } from '../ui/ProgressRing'

export function Summary() {
  const setView = useUiStore((s) => s.setView)
  const sessionId = useSessionStore((s) => s.lastFinishedId)

  const logs = useLiveQuery(
    () => (sessionId ? db.reviewLog.where('sessionId').equals(sessionId).toArray() : []),
    [sessionId],
  )

  const scored = (logs ?? []).filter((l) => l.firstAttempt)
  const correct = scored.filter((l) => l.correct).length
  const accuracy = scored.length > 0 ? correct / scored.length : 1
  const newWords = new Set(
    (logs ?? [])
      .filter((l) => l.exerciseType === 'presentation' && !l.itemId.includes('-gram-'))
      .map((l) => l.itemId),
  ).size
  const minutes = Math.max(1, Math.round((logs ?? []).reduce((s, l) => s + l.responseMs, 0) / 60000))

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 px-6 py-10 text-center">
      <h1 className="text-3xl font-bold tracking-tight">Session done</h1>
      <ProgressRing value={accuracy} size={132} stroke={10}>
        <div>
          <div className="text-3xl font-bold">{Math.round(accuracy * 100)}%</div>
          <div className="text-xs text-ink-muted">accuracy</div>
        </div>
      </ProgressRing>
      <div className="grid w-full grid-cols-3 gap-3">
        <Card>
          <p className="text-xl font-bold">{scored.length}</p>
          <p className="text-xs text-ink-muted">scored</p>
        </Card>
        <Card>
          <p className="text-xl font-bold">{newWords}</p>
          <p className="text-xs text-ink-muted">new words</p>
        </Card>
        <Card>
          <p className="text-xl font-bold">{minutes}</p>
          <p className="text-xs text-ink-muted">minutes</p>
        </Card>
      </div>
      <Button full onClick={() => setView('home')}>
        Back to home
      </Button>
    </div>
  )
}

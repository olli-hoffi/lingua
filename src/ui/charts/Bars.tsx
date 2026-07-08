export interface BarDatum {
  label: string
  /** Value in [0, 1]. */
  value: number
  detail?: string
}

/** Hand-rolled horizontal bars (no chart library, per the brief). */
export function Bars({ data }: { data: BarDatum[] }) {
  if (data.length === 0) return <p className="text-sm text-ink-faint">No data yet.</p>
  return (
    <div className="space-y-2.5">
      {data.map((d) => (
        <div key={d.label}>
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="font-medium">{d.label}</span>
            <span className="text-ink-muted">
              {Math.round(d.value * 100)}%{d.detail ? ` · ${d.detail}` : ''}
            </span>
          </div>
          <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="h-2 w-full">
            <rect x="0" y="0" width="100" height="6" rx="3" className="fill-surface-2" />
            <rect
              x="0"
              y="0"
              width={Math.max(2, d.value * 100)}
              height="6"
              rx="3"
              className="fill-accent"
            />
          </svg>
        </div>
      ))}
    </div>
  )
}

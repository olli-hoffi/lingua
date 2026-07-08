import type { CalendarDay } from '../../analytics/compute'

const CELL = 12
const GAP = 3

function intensity(reviews: number): string {
  if (reviews === 0) return 'fill-surface-2'
  if (reviews < 10) return 'fill-accent opacity-35'
  if (reviews < 30) return 'fill-accent opacity-65'
  return 'fill-accent'
}

/** GitHub-style consistency heatmap over the trailing weeks (SVG, no library). */
export function Heatmap({ days }: { days: CalendarDay[] }) {
  // pad so the first column starts on a full week
  const weeks: CalendarDay[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))
  const width = weeks.length * (CELL + GAP)
  const height = 7 * (CELL + GAP)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ maxHeight: 120 }}>
      {weeks.map((week, w) =>
        week.map((day, d) => (
          <rect
            key={day.day}
            x={w * (CELL + GAP)}
            y={d * (CELL + GAP)}
            width={CELL}
            height={CELL}
            rx={3}
            className={intensity(day.reviews)}
          >
            <title>
              {day.day}: {day.reviews} reviews, {day.newItems} new
            </title>
          </rect>
        )),
      )}
    </svg>
  )
}

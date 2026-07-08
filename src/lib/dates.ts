// Day boundary is local midnight (brief: mastery definitions). Date objects
// here are transient converters only; everything persisted stays epoch-ms
// numbers and local YYYY-MM-DD strings.

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar day key (YYYY-MM-DD) for an epoch-ms timestamp. */
export function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** True when curKey is exactly the local calendar day after prevKey. */
export function isNextDay(prevKey: string, curKey: string): boolean {
  const [y, m, d] = prevKey.split('-').map(Number)
  if (!y || !m || !d) return false
  // Anchor at local noon so DST shifts cannot move the calendar day.
  const noon = new Date(y, m - 1, d, 12)
  return dayKey(noon.getTime() + 24 * 60 * 60 * 1000) === curKey
}

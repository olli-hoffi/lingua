import { normalizeAnswer } from '../../lib/normalize'

export interface DiffSegment {
  text: string
  ok: boolean
}

/**
 * Character-level LCS diff of the typed answer against the expected one,
 * used to highlight exactly which characters went wrong.
 */
export function diffTyped(expected: string, actual: string): DiffSegment[] {
  const a = normalizeAnswer(actual)
  const b = normalizeAnswer(expected)
  if (a.length === 0) return [{ text: expected, ok: false }]

  // LCS table over small strings
  const m = a.length
  const n = b.length
  const table: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      table[i]![j] =
        a[i - 1] === b[j - 1]
          ? table[i - 1]![j - 1]! + 1
          : Math.max(table[i - 1]![j]!, table[i]![j - 1]!)
    }
  }
  // walk back: characters of `a` not in the LCS are the user's misses
  const okFlags = new Array<boolean>(m).fill(false)
  let i = m
  let j = n
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      okFlags[i - 1] = true
      i--
      j--
    } else if (table[i - 1]![j]! >= table[i]![j - 1]!) i--
    else j--
  }

  const segments: DiffSegment[] = []
  for (let k = 0; k < m; k++) {
    const last = segments[segments.length - 1]
    if (last && last.ok === okFlags[k]) last.text += a[k]!
    else segments.push({ text: a[k]!, ok: okFlags[k]! })
  }
  return segments
}

export function DiffLine({ expected, actual }: { expected: string; actual: string }) {
  const segments = diffTyped(expected, actual)
  return (
    <p className="font-medium">
      {segments.map((seg, i) => (
        <span key={i} className={seg.ok ? '' : 'rounded bg-danger-soft px-0.5 text-danger line-through'}>
          {seg.text}
        </span>
      ))}
    </p>
  )
}

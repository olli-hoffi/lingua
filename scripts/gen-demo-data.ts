// Synthesizes ~60 days of plausible learning history as a NORMAL export file
// (public/demo-data.json), loaded through the regular import path. Seeded
// prng only; rerun with `npm run gen:demo` after content changes.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ContentPack, GrammarTopic, Lang } from '../src/content/types.ts'
import type {
  CardRow,
  DayStatRow,
  ProfileRow,
  ReviewLogRow,
  SessionRow,
} from '../src/db/schema.ts'
import type { ExportFile } from '../src/db/exportImport.ts'
import { dayKey } from '../src/lib/dates.ts'
import { hashSeed, mulberry32 } from '../src/lib/prng.ts'
import { cardId } from '../src/lib/ids.ts'

const appDir = dirname(dirname(fileURLToPath(import.meta.url)))
const DAY = 86400000
const rng = mulberry32(hashSeed('lingua-demo-data-v1'))

const tables: ExportFile['tables'] = {
  cards: [],
  reviewLog: [],
  sessions: [],
  profiles: [],
  dayStats: [],
  settings: [{ key: 'activeLang', value: 'fr' }],
}
let logId = 0

function loadLexemeIds(lang: Lang): { lexemes: { id: string }[]; topics: GrammarTopic[] } {
  const dir = join(appDir, 'content/packs', lang)
  const lexemes: { id: string }[] = []
  for (const band of ['a1', 'a2']) {
    try {
      const pack = JSON.parse(readFileSync(join(dir, `${band}.json`), 'utf8')) as ContentPack
      lexemes.push(...pack.lexemes)
    } catch {
      // band pack not authored yet
    }
  }
  const topics = JSON.parse(readFileSync(join(dir, 'grammar.json'), 'utf8')) as GrammarTopic[]
  return { lexemes, topics }
}

interface SimConfig {
  lang: Lang
  days: number
  newPerDay: number
  intensity: ProfileRow['intensity']
  accuracy: number
}

function simulate(config: SimConfig, endTs: number): void {
  const { lang, days, newPerDay, intensity, accuracy } = config
  const { lexemes, topics } = loadLexemeIds(lang)
  const startTs = endTs - (days - 1) * DAY

  // which days are active (rest days break streaks realistically)
  const activeDays: number[] = []
  for (let d = 0; d < days; d++) {
    if (rng() > 0.12) activeDays.push(d)
  }

  // per-day event collectors
  const dayEvents = new Map<number, { logs: ReviewLogRow[]; intros: number }>()
  const eventsFor = (d: number) => {
    let e = dayEvents.get(d)
    if (!e) {
      e = { logs: [], intros: 0 }
      dayEvents.set(d, e)
    }
    return e
  }
  const tsFor = (d: number, seq: number) => startTs + d * DAY + 9 * 3600000 + seq * 30000
  const sessionIdFor = (d: number) => `${lang}-${startTs + d * DAY}-0`

  const logRow = (
    d: number,
    seq: number,
    card: CardRow,
    exerciseType: ReviewLogRow['exerciseType'],
    correct: boolean,
    firstAttempt: boolean,
    stabilityAfter?: number,
  ) => {
    eventsFor(d).logs.push({
      id: ++logId,
      lang,
      cardId: card.id,
      itemId: card.itemId,
      sessionId: sessionIdFor(d),
      ts: tsFor(d, seq),
      exerciseType,
      correct,
      responseMs: Math.round(3000 + rng() * (exerciseType === 'mc' ? 5000 : 15000)),
      rating: firstAttempt ? (correct ? (rng() < 0.2 ? 2 : 3) : 1) : 0,
      firstAttempt,
      stabilityAfter: firstAttempt ? stabilityAfter : undefined,
    })
  }

  /** Simulates one card's review track; returns the final card row. */
  const simulateCard = (
    itemId: string,
    itemKind: CardRow['itemKind'],
    cardType: CardRow['cardType'],
    introDay: number,
    exercises: ReviewLogRow['exerciseType'][],
  ): CardRow => {
    const intervals = [1, 3, 7, 16, 35]
    let stability = 1
    let reps = 1
    let lapses = 0
    let lastDay = introDay
    let seq = Math.floor(rng() * 20)
    for (const interval of intervals) {
      const reviewDay = lastDay + interval
      if (reviewDay >= days) break
      if (!activeDays.includes(reviewDay)) continue
      const correct = rng() < accuracy
      const exerciseType = exercises[Math.floor(rng() * exercises.length)]!
      if (correct) {
        stability = interval * (1.6 + rng() * 0.8)
      } else {
        stability = Math.max(1, stability * 0.4)
        lapses += 1
      }
      const card = stubCard()
      logRow(reviewDay, seq++, card, exerciseType, correct, true, stability)
      if (!correct && rng() < 0.8) logRow(reviewDay, seq++, card, exerciseType, true, false)
      reps += 1
      lastDay = reviewDay
    }
    const lastReview = tsFor(lastDay, 0)
    return {
      ...stubCard(),
      stability,
      reps,
      lapses,
      leech: lapses >= 3 && rng() < 0.5,
      lastReview,
      due: lastReview + Math.round(stability * DAY),
      scheduledDays: Math.round(stability),
      state: 2,
    }

    function stubCard(): CardRow {
      return {
        id: cardId(lang, itemId, cardType),
        lang,
        itemId,
        itemKind,
        cardType,
        due: 0,
        stability: 0,
        difficulty: 4 + rng() * 3,
        reps: 0,
        lapses: 0,
        state: 2,
        scheduledDays: 0,
        elapsedDays: 0,
        suspended: false,
        leech: false,
        orphaned: false,
        createdAt: tsFor(introDay, 0),
      }
    }
  }

  // vocabulary: introduce in frequency order across active days
  let nextLexeme = 0
  for (const d of activeDays) {
    for (let n = 0; n < newPerDay && nextLexeme < lexemes.length; n++, nextLexeme++) {
      const itemId = lexemes[nextLexeme]!.id
      eventsFor(d).intros += 1
      const rec = simulateCard(itemId, 'lexeme', 'recognition', d, ['mc', 'flashcard'])
      tables.cards.push(rec)
      // presentation log at introduction
      logRow(d, 25 + n, rec, 'presentation', true, false)
      if (d + 7 < days && rec.stability > 4) {
        tables.cards.push(
          simulateCard(itemId, 'lexeme', 'production', d + 7, ['typeTranslation', 'cloze']),
        )
      }
      if (lang === 'fr' && d + 16 < days && rec.stability > 7) {
        tables.cards.push(simulateCard(itemId, 'lexeme', 'listening', d + 16, ['listeningMC']))
      }
    }
  }

  // grammar: a topic every ~6 active days
  topics.forEach((topic, i) => {
    const introIdx = 2 + i * 6
    const introDay = activeDays[introIdx]
    if (introDay === undefined) return
    const types = [...new Set(topic.exercises.map((e) => e.type))]
    const card = simulateCard(topic.id, 'grammar', 'grammar', introDay, types)
    tables.cards.push(card)
    logRow(introDay, 60, card, 'presentation', true, false)
    // extra drills so topic accuracy windows fill up
    for (let k = 0; k < 8; k++) {
      const drillDay = introDay + 1 + Math.floor(rng() * Math.max(1, days - introDay - 2))
      if (drillDay < days && activeDays.includes(drillDay)) {
        logRow(drillDay, 70 + k, card, types[Math.floor(rng() * types.length)]!, rng() < 0.82, false)
      }
    }
  })

  // practice: writing/speaking every other active day
  for (const [i, d] of activeDays.entries()) {
    if (i % 2 === 0 && tables.cards.length > 0) {
      const anchor = tables.cards[Math.floor(rng() * Math.min(20, tables.cards.length))]!
      if (anchor.lang === lang) {
        logRow(d, 90, anchor, rng() < 0.5 ? 'writing' : 'speaking', true, false)
      }
    }
  }

  // sessions + day stats from collected events
  for (const [d, events] of [...dayEvents.entries()].sort((a, b) => a[0] - b[0])) {
    const scoredLogs = events.logs.filter((l) => l.firstAttempt)
    tables.sessions.push({
      id: sessionIdFor(d),
      lang,
      startedAt: tsFor(d, 0),
      completedAt: tsFor(d, events.logs.length + 1),
      status: 'done',
      seed: hashSeed(`${lang}:${d}`),
      queue: [],
      cursor: 0,
      plannedMin: intensity === 'casual' ? 10 : intensity === 'intensive' ? 45 : 25,
    } satisfies SessionRow)
    tables.dayStats.push({
      lang,
      day: dayKey(tsFor(d, 0)),
      reviews: scoredLogs.length,
      newItems: events.intros,
      correct: scoredLogs.filter((l) => l.correct).length,
      timeMs: events.logs.reduce((s, l) => s + l.responseMs, 0),
    } satisfies DayStatRow)
    tables.reviewLog.push(...events.logs)
  }

  // streak = trailing consecutive active days
  let streak = 0
  for (let d = days - 1; d >= 0 && activeDays.includes(d); d--) streak += 1
  const lastActive = activeDays[activeDays.length - 1] ?? 0
  tables.profiles.push({
    lang,
    startingLevel: 'beginner',
    intensity,
    createdAt: startTs,
    lastSessionAt: tsFor(lastActive, 100),
    streakCount: Math.max(1, streak),
    streakLastDay: dayKey(tsFor(lastActive, 0)),
  } satisfies ProfileRow)
}

const endTs = Date.now()
simulate({ lang: 'fr', days: 60, newPerDay: 5, intensity: 'serious', accuracy: 0.88 }, endTs)
simulate({ lang: 'af', days: 21, newPerDay: 4, intensity: 'casual', accuracy: 0.85 }, endTs)

const file: ExportFile = {
  formatVersion: 1,
  exportedAt: endTs,
  appVersion: '0.1.0',
  tables,
}
const out = join(appDir, 'public/demo-data.json')
writeFileSync(out, JSON.stringify(file))
console.log(
  `demo data written: ${tables.cards.length} cards, ${tables.reviewLog.length} logs, ` +
    `${tables.sessions.length} sessions, ${tables.dayStats.length} day stats -> ${out}`,
)

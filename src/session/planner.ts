import type { Band, Lang, Lexeme } from '../content/types'
import type { ContentStore } from '../content/store'
import type { ExerciseType, QueueItem, SessionRow } from '../db/schema'
import {
  cardsForLang,
  dueCards,
  getProfile,
  introducedLexemeIds,
  logsForLang,
  putSession,
  sessionsForDay,
} from '../db/repo'
import { dayKey } from '../lib/dates'
import { cardId, newSessionId } from '../lib/ids'
import { hashSeed, mulberry32, pick } from '../lib/prng'
import {
  INTENSITY,
  itemCostSeconds,
  REVIEW_BUDGET_SHARE,
  AVG_REVIEW_SECONDS,
} from '../srs/config'
import { retrievability } from '../srs/fsrsAdapter'
import { runLadder } from '../srs/ladder'
import { topicMastered, topicUnlocked } from '../srs/mastery'
import { pickExercise } from './exercisePicker'

const BAND_ORDER: Band[] = ['a1', 'a2', 'b1', 'b2']
const GRAMMAR_EXERCISES_PER_BLOCK = 4
const EXPLANATION_COST_S = 20

/** Backlog throttle: a growing due pile freezes or halves new items. */
export function throttledNewBudget(
  dueCount: number,
  reviewCapacity: number,
  newBudget: number,
): number {
  if (dueCount > 2.0 * reviewCapacity) return 0
  if (dueCount > 1.2 * reviewCapacity) return Math.floor(newBudget / 2)
  return newBudget
}

interface Pools {
  reviews: QueueItem[]
  /** Intro blocks: [presentation, recognition mc now, recognition mc again >= 3 later]. */
  intros: QueueItem[][]
  grammar: QueueItem[]
}

const POOL_WEIGHTS = { reviews: 0.65, intros: 0.25, grammar: 0.1 } as const
type PoolName = keyof typeof POOL_WEIGHTS

/**
 * Greedy weighted interleave with two constraints:
 * (a) max 2 consecutive items of the same exerciseType
 * (b) the same lexeme reappears only after >= 3 intervening items
 *     (exempting the fused presentation -> first-mc intro pair)
 * If nothing satisfies (a) it is relaxed; (b) relaxes only as the final
 * anti-deadlock fallback.
 */
export function interleave(pools: Pools, rng: () => number): QueueItem[] {
  const reviews = [...pools.reviews]
  const intros = pools.intros.map((b) => [...b])
  const grammar = [...pools.grammar]
  const deferred: { item: QueueItem; notBefore: number }[] = []
  const result: QueueItem[] = []

  const runsAfoulOfA = (item: QueueItem) => {
    const n = result.length
    return (
      n >= 2 &&
      result[n - 1]!.exerciseType === item.exerciseType &&
      result[n - 2]!.exerciseType === item.exerciseType
    )
  }
  const runsAfoulOfB = (item: QueueItem) =>
    result.slice(-3).some((placed) => placed.itemId === item.itemId)

  const emit = (item: QueueItem) => result.push(item)

  const emitIntroBlock = (block: QueueItem[]) => {
    const [presentation, firstMc, secondMc] = block
    if (presentation) emit(presentation)
    if (firstMc) emit(firstMc) // fused: immediately after its presentation
    if (secondMc) deferred.push({ item: secondMc, notBefore: result.length + 3 })
  }

  const poolOrder = (): PoolName[] => {
    // weighted sample without replacement over non-empty pools
    const entries = (Object.keys(POOL_WEIGHTS) as PoolName[]).filter((name) =>
      name === 'reviews' ? reviews.length > 0 : name === 'intros' ? intros.length > 0 : grammar.length > 0,
    )
    const order: PoolName[] = []
    const remaining = [...entries]
    while (remaining.length > 0) {
      const total = remaining.reduce((s, name) => s + POOL_WEIGHTS[name], 0)
      let roll = rng() * total
      let chosen = remaining[remaining.length - 1]!
      for (const name of remaining) {
        roll -= POOL_WEIGHTS[name]
        if (roll <= 0) {
          chosen = name
          break
        }
      }
      order.push(chosen)
      remaining.splice(remaining.indexOf(chosen), 1)
    }
    return order
  }

  const headOf = (name: PoolName): QueueItem | undefined =>
    name === 'reviews' ? reviews[0] : name === 'intros' ? intros[0]?.[0] : grammar[0]

  const takeFrom = (name: PoolName) => {
    if (name === 'reviews') emit(reviews.shift()!)
    else if (name === 'grammar') emit(grammar.shift()!)
    else emitIntroBlock(intros.shift()!)
  }

  while (reviews.length || intros.length || grammar.length || deferred.length) {
    // ready re-asks first: they exist to hit their >= 3 gap, not to wait forever
    const readyIdx = deferred.findIndex((d) => d.notBefore <= result.length)
    if (readyIdx !== -1) {
      const ready = deferred[readyIdx]!
      if (!runsAfoulOfA(ready.item) && !runsAfoulOfB(ready.item)) {
        deferred.splice(readyIdx, 1)
        emit(ready.item)
        continue
      }
    }

    const order = poolOrder()
    let placed = false
    // pass 1: both constraints; pass 2: relax (a)
    for (const relaxA of [false, true]) {
      for (const name of order) {
        const head = headOf(name)
        if (!head) continue
        if (!relaxA && runsAfoulOfA(head)) continue
        if (runsAfoulOfB(head)) continue
        takeFrom(name)
        placed = true
        break
      }
      if (placed) break
    }
    if (placed) continue

    // nothing satisfies (b): emit whatever exists rather than deadlocking
    if (order.length > 0) {
      takeFrom(order[0]!)
    } else {
      const d = deferred.shift()!
      emit(d.item)
    }
  }

  return result
}

function activeBandCandidates(
  store: ContentStore,
  startingLevel: 'beginner' | Band,
  introduced: Set<string>,
): Lexeme[] {
  const startIdx = startingLevel === 'beginner' ? 0 : BAND_ORDER.indexOf(startingLevel)
  for (const band of BAND_ORDER.slice(Math.max(startIdx, 0))) {
    const fresh = store.lexemesByFreq().filter((l) => l.cefr === band && !introduced.has(l.id))
    if (fresh.length > 0) return fresh
  }
  // everything from the starting band on is introduced: fall back to earlier bands
  const anywhere = store.lexemesByFreq().filter((l) => !introduced.has(l.id))
  return anywhere
}

/** Builds and persists today's session for the language. */
export async function generateSession(
  lang: Lang,
  now: number,
  store: ContentStore,
  tts: boolean,
): Promise<SessionRow> {
  const profile = await getProfile(lang)
  if (!profile) throw new Error(`no profile for "${lang}" — onboard first`)

  const { budgetMin, newBudget: baseNewBudget } = INTENSITY[profile.intensity]
  const sessionsToday = await sessionsForDay(lang, dayKey(now))
  const seed = hashSeed(`${lang}:${dayKey(now)}:${sessionsToday}`)
  const rng = mulberry32(seed)

  // create earned production/listening cards before planning
  await runLadder(lang, baseNewBudget, tts, now)

  const due = (await dueCards(lang, now)).sort(
    (a, b) => retrievability(a, now) - retrievability(b, now),
  )

  const budgetSec = budgetMin * 60
  const reviewBudgetSec = budgetSec * REVIEW_BUDGET_SHARE
  const reviewCapacity = Math.floor(reviewBudgetSec / AVG_REVIEW_SECONDS)
  const newBudget = throttledNewBudget(due.length, reviewCapacity, baseNewBudget)

  // review slice: most-at-risk first while the estimated cost fits the share
  const reviews: QueueItem[] = []
  let reviewCost = 0
  for (const card of due) {
    const exerciseType = pickExercise(card, rng, tts, store)
    const cost = itemCostSeconds(exerciseType)
    if (reviewCost + cost > reviewBudgetSec) break
    reviewCost += cost
    reviews.push({ kind: 'review', cardId: card.id, itemId: card.itemId, exerciseType, isRetry: false })
  }

  // new lexeme intro blocks from the active band
  const introduced = await introducedLexemeIds(lang)
  const newLexemes = activeBandCandidates(store, profile.startingLevel, introduced).slice(0, newBudget)
  const intros: QueueItem[][] = newLexemes.map((lex) => [
    { kind: 'newIntro', itemId: lex.id, exerciseType: 'presentation', isRetry: false },
    { kind: 'newIntro', itemId: lex.id, exerciseType: 'mc', isRetry: false },
    { kind: 'newIntro', itemId: lex.id, exerciseType: 'mc', isRetry: false },
  ])
  const introCost = intros.length * (10 + 2 * itemCostSeconds('mc'))

  // grammar block for the first unlocked, unmastered topic — if time remains
  const grammar: QueueItem[] = []
  const allCards = await cardsForLang(lang)
  const grammarCards = new Map(
    allCards.filter((c) => c.cardType === 'grammar').map((c) => [c.itemId, c]),
  )
  const logs = await logsForLang(lang)
  const topics = store
    .allGrammar()
    .sort((a, b) => BAND_ORDER.indexOf(a.cefr) - BAND_ORDER.indexOf(b.cefr) || a.id.localeCompare(b.id))
  const nextTopic = topics.find((topic) => {
    const card = grammarCards.get(topic.id)
    const topicLogs = logs.filter((l) => l.itemId === topic.id && l.firstAttempt)
    return topicUnlocked(topic, grammarCards) && !topicMastered(card, topicLogs)
  })
  if (nextTopic) {
    const types = [...new Set(nextTopic.exercises.map((e) => e.type))]
    const needsIntro = !grammarCards.has(nextTopic.id)
    const grammarCost =
      (needsIntro ? EXPLANATION_COST_S : 0) + GRAMMAR_EXERCISES_PER_BLOCK * itemCostSeconds('fillBlank')
    if (reviewCost + introCost + grammarCost <= budgetSec) {
      if (needsIntro)
        grammar.push({ kind: 'grammarIntro', itemId: nextTopic.id, exerciseType: 'presentation', isRetry: false })
      for (let i = 0; i < GRAMMAR_EXERCISES_PER_BLOCK; i++) {
        grammar.push({
          kind: 'review',
          cardId: cardId(lang, nextTopic.id, 'grammar'),
          itemId: nextTopic.id,
          exerciseType: pick(rng, types) as ExerciseType,
          isRetry: false,
        })
      }
    }
  }

  const queue = interleave({ reviews, intros, grammar }, rng)

  // one open practice prompt per day, never for casual, always last
  if (profile.intensity !== 'casual') {
    const today = dayKey(now)
    const practicedToday = logs.some(
      (l) => (l.exerciseType === 'writing' || l.exerciseType === 'speaking') && dayKey(l.ts) === today,
    )
    const anchors = [...introduced, ...newLexemes.map((l) => l.id)]
    if (!practicedToday && anchors.length > 0) {
      queue.push({
        kind: 'practice',
        itemId: pick(rng, anchors),
        exerciseType: rng() < 0.5 ? 'writing' : 'speaking',
        isRetry: false,
      })
    }
  }

  const session: SessionRow = {
    id: newSessionId(lang, now, sessionsToday),
    lang,
    startedAt: now,
    status: 'active',
    seed,
    queue,
    cursor: 0,
    plannedMin: budgetMin,
  }
  await putSession(session)
  return session
}

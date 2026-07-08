import type { Lang } from '../content/types'
import type { CardRow } from '../db/schema'
import { bulkPutCards, cardsForLang } from '../db/repo'
import { cardId } from '../lib/ids'
import { LISTENING_UNLOCK_STABILITY, PRODUCTION_UNLOCK_STABILITY } from './config'
import { newCardRow } from './fsrsAdapter'

/**
 * Creates earned production/listening cards (the card ladder):
 * - recognition in Review state with stability >= 4 earns a production card
 * - production with stability >= 7 earns a listening card, but only when the
 *   device can speak the language (no TTS: listening cards are never created)
 * Promotions are capped (they count against the day's new-item budget).
 * Returns the number of cards created.
 */
export async function runLadder(
  lang: Lang,
  maxPromotions: number,
  ttsAvailable: boolean,
  now: number,
): Promise<number> {
  if (maxPromotions <= 0) return 0

  const cards = await cardsForLang(lang)
  const existing = new Set(cards.map((c) => c.id))
  const created: CardRow[] = []

  const eligible = (c: CardRow) => !c.suspended && !c.orphaned
  const byItemId = (a: CardRow, b: CardRow) => a.itemId.localeCompare(b.itemId)

  for (const rec of cards.filter((c) => c.cardType === 'recognition' && eligible(c)).sort(byItemId)) {
    if (created.length >= maxPromotions) break
    const prodId = cardId(lang, rec.itemId, 'production')
    if (rec.state === 2 && rec.stability >= PRODUCTION_UNLOCK_STABILITY && !existing.has(prodId)) {
      created.push(newCardRow(lang, rec.itemId, 'lexeme', 'production', now))
      existing.add(prodId)
    }
  }

  if (ttsAvailable) {
    for (const prod of cards.filter((c) => c.cardType === 'production' && eligible(c)).sort(byItemId)) {
      if (created.length >= maxPromotions) break
      const listenId = cardId(lang, prod.itemId, 'listening')
      if (prod.stability >= LISTENING_UNLOCK_STABILITY && !existing.has(listenId)) {
        created.push(newCardRow(lang, prod.itemId, 'lexeme', 'listening', now))
        existing.add(listenId)
      }
    }
  }

  if (created.length > 0) await bulkPutCards(created)
  return created.length
}

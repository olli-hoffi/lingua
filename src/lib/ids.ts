import type { Lang } from '../content/types'
import type { CardType } from '../db/schema'

export function cardId(lang: Lang, itemId: string, cardType: CardType): string {
  return `${lang}:${itemId}:${cardType}`
}

/** Session ids stay unique per device: start time plus same-day counter. */
export function newSessionId(lang: Lang, startedAt: number, count: number): string {
  return `${lang}-${startedAt}-${count}`
}

import type { Band, Lang } from './types'

/**
 * Learner-facing can-do summaries per band, distilled from the CEFR
 * descriptors (French: DELF/Beacco; Afrikaans: adapted from the Dutch CEFR
 * infrastructure, self-assessed). Full inventories: docs/cefr-curriculum.md
 * in the world folder.
 */
export const BAND_CAN_DOS: Record<Lang, Record<Band, string>> = {
  fr: {
    a1: 'introduce yourself, order food and drinks, ask simple questions, handle numbers, time and dates',
    a2: 'manage everyday errands and small talk, describe your day in past and future, write short messages',
    b1: 'get by while traveling, tell stories and give opinions with reasons, follow the gist of radio and articles',
    b2: 'follow native-speed conversation and news, argue a position with structured reasons, read novels and opinion pieces comfortably',
  },
  af: {
    a1: 'greet, introduce yourself, shop and order with simple sentences, handle numbers, time and dates',
    a2: 'chat about daily life in past and future, run errands, write short messages with solid word order',
    b1: 'follow conversations on familiar topics, tell stories with subclauses and passives, give opinions with reasons',
    b2: 'follow RSG news and kykNET discussions, read Netwerk24 opinion pieces, argue a viewpoint and control the u/jy register',
  },
}

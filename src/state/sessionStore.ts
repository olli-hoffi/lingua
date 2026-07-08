import { create } from 'zustand'
import type { SessionRow } from '../db/schema'
import type { AnswerOutcome } from '../session/answer'

/**
 * Ephemeral play state only (guardrail 2): the authoritative session row
 * lives in Dexie and is re-read on resume; this store just mirrors the row
 * currently being played plus transient feedback state.
 */
interface SessionState {
  session: SessionRow | null
  phase: 'question' | 'feedback'
  outcome: AnswerOutcome | null
  lastFinishedId: string | null
  start: (session: SessionRow) => void
  showFeedback: (outcome: AnswerOutcome) => void
  advance: () => void
  finish: (sessionId: string) => void
  reset: () => void
}

export const useSessionStore = create<SessionState>()((set, get) => ({
  session: null,
  phase: 'question',
  outcome: null,
  lastFinishedId: null,
  start: (session) => set({ session, phase: 'question', outcome: null }),
  showFeedback: (outcome) => set({ outcome, phase: 'feedback', session: outcome.session }),
  advance: () => set({ phase: 'question', outcome: null }),
  finish: (sessionId) =>
    set({ lastFinishedId: sessionId, session: null, phase: 'question', outcome: null }),
  reset: () => {
    if (get().session) set({ session: null, phase: 'question', outcome: null })
  },
}))

import { create } from 'zustand'
import type { Lang } from '../content/types'

export type View =
  | 'onboarding'
  | 'home'
  | 'session'
  | 'summary'
  | 'library'
  | 'grammar'
  | 'analytics'
  | 'settings'

export type Theme = 'light' | 'dark' | 'system'

interface UiState {
  view: View
  activeLang: Lang
  theme: Theme
  grammarTopicId: string | null
  setView: (view: View) => void
  setLang: (lang: Lang) => void
  setTheme: (theme: Theme) => void
  openGrammarTopic: (topicId: string) => void
}

export const useUiStore = create<UiState>()((set) => ({
  view: 'onboarding',
  activeLang: 'fr',
  theme: 'system',
  grammarTopicId: null,
  setView: (view) => set({ view }),
  setLang: (activeLang) => set({ activeLang }),
  setTheme: (theme) => set({ theme }),
  openGrammarTopic: (grammarTopicId) => set({ grammarTopicId, view: 'grammar' }),
}))

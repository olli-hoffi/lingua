export type Lang = 'fr' | 'af'
export type Band = 'a1' | 'a2' | 'b1' | 'b2'
export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adj'
  | 'adv'
  | 'pron'
  | 'prep'
  | 'conj'
  | 'det'
  | 'num'
  | 'interj'
  | 'phrase'

export interface ContentPack {
  schemaVersion: 1
  lang: Lang
  band: Band
  packVersion: string // semver
  license: string // e.g. "CC-BY 2.0 (Tatoeba); Lexique 3.83"
  lexemes: Lexeme[]
  sentences: Sentence[]
}

export interface Lexeme {
  id: string // stable, never reused: "fr-lex-00042"
  lemma: string
  translations: string[] // EN; [0] = primary display
  altForms?: string[] // extra accepted answers (plural, key conjugations)
  pos: PartOfSpeech
  gender?: 'm' | 'f'
  cefr: Band
  freqRank: number
  ipa?: string
  pronunciationHint?: string // "roughly: bohn-ZHOOR"
  exampleSentenceIds: string[] // >= 1, must resolve
  grammarRefs: string[]
  tags: string[]
}

export interface Sentence {
  id: string
  text: string
  translation: string
  lexemeIds: string[]
  grammarIds: string[]
  cefr: Band
  clozeTargets?: { lexemeId: string; surfaceForm: string; tokenIndex: number }[]
}

export interface GrammarTopic {
  id: string
  lang: Lang
  cefr: Band
  title: string
  explanationMd: string // <= 150 words, practical
  patterns: string[] // "ne ... pas"
  prereqIds: string[]
  examples: { text: string; translation: string; note?: string }[]
  exercises: GrammarExercise[] // >= 5 per topic
}

export type GrammarExercise =
  | { type: 'transformation'; instruction: string; prompt: string; answers: string[] }
  | { type: 'mc'; prompt: string; options: string[]; correctIndex: number; feedback?: string }
  | { type: 'fillBlank'; textWithBlank: string; answers: string[]; hint?: string }
  | { type: 'ordering'; tokens: string[]; answer: string }

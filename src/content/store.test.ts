import { describe, expect, it } from 'vitest'
import type { ContentPack, GrammarTopic, Lexeme } from './types'
import { ContentStore } from './store'

const lex = (id: string, lemma: string, pos: Lexeme['pos'], freqRank: number): Lexeme => ({
  id,
  lemma,
  translations: [lemma],
  pos,
  cefr: 'a1',
  freqRank,
  exampleSentenceIds: ['fr-sent-00001'],
  grammarRefs: [],
  tags: [],
})

const pack: ContentPack = {
  schemaVersion: 1,
  lang: 'fr',
  band: 'a1',
  packVersion: '1.0.0',
  license: 'test',
  lexemes: [
    lex('fr-lex-00001', 'bonjour', 'interj', 80),
    lex('fr-lex-00002', 'chien', 'noun', 180),
    lex('fr-lex-00003', 'chat', 'noun', 190),
    lex('fr-lex-00004', 'le', 'det', 1),
  ],
  sentences: [
    {
      id: 'fr-sent-00001',
      text: 'Le chien mange.',
      translation: 'The dog eats.',
      lexemeIds: ['fr-lex-00004', 'fr-lex-00002'],
      grammarIds: [],
      cefr: 'a1',
      clozeTargets: [{ lexemeId: 'fr-lex-00002', surfaceForm: 'chien', tokenIndex: 1 }],
    },
  ],
}

const grammar: GrammarTopic[] = [
  {
    id: 'fr-gram-articles',
    lang: 'fr',
    cefr: 'a1',
    title: 'Articles',
    explanationMd: 'Short.',
    patterns: [],
    prereqIds: [],
    examples: [{ text: 'Le chien.', translation: 'The dog.' }],
    exercises: [],
  },
]

describe('ContentStore', () => {
  const store = new ContentStore([pack], grammar)

  it('indexes by id', () => {
    expect(store.lexemeById('fr-lex-00002')?.lemma).toBe('chien')
    expect(store.sentenceById('fr-sent-00001')?.translation).toBe('The dog eats.')
    expect(store.grammarById('fr-gram-articles')?.title).toBe('Articles')
  })

  it('sorts lexemes by frequency rank', () => {
    expect(store.lexemesByFreq().map((l) => l.lemma)).toEqual(['le', 'bonjour', 'chien', 'chat'])
  })

  it('indexes by part of speech', () => {
    expect(store.byPos('noun').map((l) => l.lemma)).toEqual(['chien', 'chat'])
    expect(store.byPos('verb')).toEqual([])
  })

  it('finds cloze sentences per lexeme', () => {
    expect(store.clozeSentencesFor('fr-lex-00002').map((s) => s.id)).toEqual(['fr-sent-00001'])
    expect(store.clozeSentencesFor('fr-lex-00001')).toEqual([])
  })

  it('reports counts', () => {
    expect(store.counts).toEqual({ lexemes: 4, sentences: 1, topics: 1 })
  })
})

import { describe, expect, it } from 'vitest'
import type { ContentPack, GrammarTopic } from './types'
import { validateLanguage } from './validate'

function corpus(): { packs: ContentPack[]; grammar: GrammarTopic[] } {
  const packs: ContentPack[] = [
    {
      schemaVersion: 1,
      lang: 'fr',
      band: 'a1',
      packVersion: '1.0.0',
      license: 'test fixture',
      lexemes: [
        {
          id: 'fr-lex-00001',
          lemma: 'bonjour',
          translations: ['hello', 'good morning'],
          pos: 'interj',
          cefr: 'a1',
          freqRank: 30,
          exampleSentenceIds: ['fr-sent-00001'],
          grammarRefs: [],
          tags: ['greetings'],
        },
        {
          id: 'fr-lex-00002',
          lemma: 'savoir',
          translations: ['to know'],
          altForms: ['sais', 'sait'],
          pos: 'verb',
          cefr: 'a1',
          freqRank: 60,
          exampleSentenceIds: ['fr-sent-00002'],
          grammarRefs: ['fr-gram-negation'],
          tags: [],
        },
      ],
      sentences: [
        {
          id: 'fr-sent-00001',
          text: 'Bonjour madame.',
          translation: 'Hello, madam.',
          lexemeIds: ['fr-lex-00001'],
          grammarIds: [],
          cefr: 'a1',
          clozeTargets: [{ lexemeId: 'fr-lex-00001', surfaceForm: 'Bonjour', tokenIndex: 0 }],
        },
        {
          id: 'fr-sent-00002',
          text: 'Je ne sais pas.',
          translation: 'I do not know.',
          lexemeIds: ['fr-lex-00002'],
          grammarIds: ['fr-gram-negation'],
          cefr: 'a1',
          clozeTargets: [{ lexemeId: 'fr-lex-00002', surfaceForm: 'sais', tokenIndex: 2 }],
        },
      ],
    },
  ]
  const grammar: GrammarTopic[] = [
    {
      id: 'fr-gram-negation',
      lang: 'fr',
      cefr: 'a1',
      title: 'Negation with ne ... pas',
      explanationMd: 'Wrap the verb with ne and pas to negate it.',
      patterns: ['ne ... pas'],
      prereqIds: [],
      examples: [{ text: 'Je ne sais pas.', translation: 'I do not know.' }],
      exercises: [
        {
          type: 'mc',
          prompt: 'Pick the negated form of "je sais".',
          options: ['je ne sais pas', 'je sais pas ne', 'ne je sais pas'],
          correctIndex: 0,
        },
        {
          type: 'fillBlank',
          textWithBlank: 'Je ___ sais pas.',
          answers: ['ne'],
        },
        {
          type: 'ordering',
          tokens: ['Je', 'ne', 'sais', 'pas'],
          answer: 'Je ne sais pas',
        },
        {
          type: 'transformation',
          instruction: 'Negate the sentence.',
          prompt: 'Je sais.',
          answers: ['Je ne sais pas.', 'Je ne sais pas'],
        },
        {
          type: 'mc',
          prompt: 'Where does "pas" go?',
          options: ['after the verb', 'before the verb'],
          correctIndex: 0,
        },
      ],
    },
  ]
  return { packs, grammar }
}

const broken = (mutate: (c: ReturnType<typeof corpus>) => void) => {
  const c = corpus()
  mutate(c)
  return validateLanguage(c.packs, c.grammar)
}

describe('validateLanguage', () => {
  it('passes a valid corpus', () => {
    const { packs, grammar } = corpus()
    expect(validateLanguage(packs, grammar)).toEqual([])
  })

  it('flags duplicate lexeme ids', () => {
    const issues = broken((c) => {
      c.packs[0]!.lexemes[1]!.id = 'fr-lex-00001'
    })
    expect(issues.some((i) => i.message.includes('duplicate lexeme id'))).toBe(true)
  })

  it('flags unresolved exampleSentenceIds', () => {
    const issues = broken((c) => {
      c.packs[0]!.lexemes[0]!.exampleSentenceIds = ['fr-sent-99999']
    })
    expect(issues.some((i) => i.message.includes('does not resolve'))).toBe(true)
  })

  it('flags unresolved grammarRefs', () => {
    const issues = broken((c) => {
      c.packs[0]!.lexemes[1]!.grammarRefs = ['fr-gram-ghost']
    })
    expect(issues.some((i) => i.message.includes('grammarRef "fr-gram-ghost"'))).toBe(true)
  })

  it('flags unresolved prereqIds', () => {
    const issues = broken((c) => {
      c.grammar[0]!.prereqIds = ['fr-gram-ghost']
    })
    expect(issues.some((i) => i.message.includes('prereqId "fr-gram-ghost"'))).toBe(true)
  })

  it('flags out-of-range cloze tokenIndex', () => {
    const issues = broken((c) => {
      c.packs[0]!.sentences[0]!.clozeTargets![0]!.tokenIndex = 9
    })
    expect(issues.some((i) => i.message.includes('out of range'))).toBe(true)
  })

  it('flags cloze lexeme missing from sentence.lexemeIds', () => {
    const issues = broken((c) => {
      c.packs[0]!.sentences[0]!.clozeTargets![0]!.lexemeId = 'fr-lex-00002'
    })
    expect(issues.some((i) => i.message.includes('not in sentence.lexemeIds'))).toBe(true)
  })

  it('flags cloze surfaceForm not matching the token', () => {
    const issues = broken((c) => {
      c.packs[0]!.sentences[0]!.clozeTargets![0]!.surfaceForm = 'merci'
    })
    expect(issues.some((i) => i.message.includes('does not contain surfaceForm'))).toBe(true)
  })

  it('flags wrong schemaVersion', () => {
    const issues = broken((c) => {
      // @ts-expect-error deliberately broken fixture
      c.packs[0]!.schemaVersion = 2
    })
    expect(issues.some((i) => i.message.includes('schemaVersion'))).toBe(true)
  })

  it('flags topics with fewer than 5 exercises', () => {
    const issues = broken((c) => {
      c.grammar[0]!.exercises = c.grammar[0]!.exercises.slice(0, 4)
    })
    expect(issues.some((i) => i.message.includes('>= 5 exercises'))).toBe(true)
  })

  it('flags ordering exercises whose tokens do not rebuild the answer', () => {
    const issues = broken((c) => {
      c.grammar[0]!.exercises[2] = {
        type: 'ordering',
        tokens: ['Je', 'ne', 'sais'],
        answer: 'Je ne sais pas',
      }
    })
    expect(issues.some((i) => i.message.includes('reassemble'))).toBe(true)
  })

  it('flags prereq cycles', () => {
    const issues = broken((c) => {
      const second: GrammarTopic = {
        ...structuredClone(c.grammar[0]!),
        id: 'fr-gram-articles',
        title: 'Articles',
        prereqIds: ['fr-gram-negation'],
      }
      c.grammar[0]!.prereqIds = ['fr-gram-articles']
      c.grammar.push(second)
    })
    expect(issues.some((i) => i.message.includes('prereq cycle'))).toBe(true)
  })

  it('enforces the curriculum lexeme ceiling', () => {
    const issues = broken((c) => {
      const pack = c.packs[0]!
      const template = structuredClone(pack.lexemes[0]!)
      for (let i = 3; i <= 5001; i++) {
        pack.lexemes.push({
          ...template,
          id: `fr-lex-${String(i).padStart(5, '0')}`,
          freqRank: i,
        })
      }
    })
    expect(issues.some((i) => i.message.includes('lexeme cap exceeded'))).toBe(true)
  })

  it('flags cefr/band mismatches', () => {
    const issues = broken((c) => {
      c.packs[0]!.lexemes[0]!.cefr = 'a2'
    })
    expect(issues.some((i) => i.message.includes('does not match pack band'))).toBe(true)
  })
})

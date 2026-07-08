import type {
  ContentPack,
  GrammarTopic,
  Lang,
  Lexeme,
  PartOfSpeech,
  Sentence,
} from './types'

/**
 * In-memory index over one language's static content. Content is never
 * copied into Dexie; this store is rebuilt from the JSON packs on load.
 */
export class ContentStore {
  readonly lang: Lang
  private readonly lexemes = new Map<string, Lexeme>()
  private readonly sentences = new Map<string, Sentence>()
  private readonly topics = new Map<string, GrammarTopic>()
  private readonly freqSorted: Lexeme[]
  private readonly posIndex = new Map<PartOfSpeech, Lexeme[]>()
  private readonly clozeIndex = new Map<string, Sentence[]>()

  constructor(packs: ContentPack[], grammar: GrammarTopic[]) {
    this.lang = packs[0]?.lang ?? 'fr'
    for (const pack of packs) {
      for (const lex of pack.lexemes) this.lexemes.set(lex.id, lex)
      for (const sent of pack.sentences) {
        this.sentences.set(sent.id, sent)
        for (const target of sent.clozeTargets ?? []) {
          const list = this.clozeIndex.get(target.lexemeId) ?? []
          list.push(sent)
          this.clozeIndex.set(target.lexemeId, list)
        }
      }
    }
    for (const topic of grammar) this.topics.set(topic.id, topic)

    this.freqSorted = [...this.lexemes.values()].sort((a, b) => a.freqRank - b.freqRank)
    for (const lex of this.freqSorted) {
      const list = this.posIndex.get(lex.pos) ?? []
      list.push(lex)
      this.posIndex.set(lex.pos, list)
    }
  }

  lexemeById(id: string): Lexeme | undefined {
    return this.lexemes.get(id)
  }

  sentenceById(id: string): Sentence | undefined {
    return this.sentences.get(id)
  }

  grammarById(id: string): GrammarTopic | undefined {
    return this.topics.get(id)
  }

  /** All lexemes sorted by ascending frequency rank (most frequent first). */
  lexemesByFreq(): Lexeme[] {
    return this.freqSorted
  }

  byPos(pos: PartOfSpeech): Lexeme[] {
    return this.posIndex.get(pos) ?? []
  }

  allGrammar(): GrammarTopic[] {
    return [...this.topics.values()]
  }

  /** Sentences that carry a cloze target for the given lexeme. */
  clozeSentencesFor(lexemeId: string): Sentence[] {
    return this.clozeIndex.get(lexemeId) ?? []
  }

  get counts(): { lexemes: number; sentences: number; topics: number } {
    return {
      lexemes: this.lexemes.size,
      sentences: this.sentences.size,
      topics: this.topics.size,
    }
  }
}

import type {
  Band,
  ContentPack,
  GrammarExercise,
  GrammarTopic,
  Lang,
  PartOfSpeech,
} from './types'

export interface ValidationIssue {
  path: string
  message: string
}

const LANGS: readonly Lang[] = ['fr', 'af']
const BANDS: readonly Band[] = ['a1', 'a2', 'b1', 'b2']
const POS: readonly PartOfSpeech[] = [
  'noun',
  'verb',
  'adj',
  'adv',
  'pron',
  'prep',
  'conj',
  'det',
  'num',
  'interj',
  'phrase',
]

// Curriculum ceilings per language (docs/cefr-curriculum.md). The original
// 300/150/20 seed caps (guardrail 5) applied to the hand-authored seed phase,
// which is complete; these now only catch runaway imports.
export const MAX_LEXEMES = 5000
export const MAX_TOPICS = 60
export const MAX_SENTENCES = 2500

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const isStrArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string' && x.length > 0)

const stripPunct = (s: string) => s.toLowerCase().replace(/[.,!?;:"«»()¿¡…]/g, '')

/**
 * Validates one language's whole corpus (all band packs + grammar topics):
 * field-level schema plus cross-file referential integrity.
 */
export function validateLanguage(
  packs: ContentPack[],
  grammar: GrammarTopic[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const add = (path: string, message: string) => issues.push({ path, message })

  if (packs.length === 0) {
    add('packs', 'no content packs given')
    return issues
  }
  const lang = packs[0]?.lang

  const lexemeIds = new Set<string>()
  const sentenceIds = new Set<string>()
  const topicIds = new Set<string>()

  // ---- pass 1: field-level checks + id collection -------------------------
  for (const pack of packs) {
    const p = `${pack.lang}/${pack.band}`
    if (pack.schemaVersion !== 1) add(p, `schemaVersion must be 1, got ${pack.schemaVersion}`)
    if (!LANGS.includes(pack.lang)) add(p, `unknown lang "${pack.lang}"`)
    if (pack.lang !== lang) add(p, `pack lang "${pack.lang}" differs from corpus lang "${lang}"`)
    if (!BANDS.includes(pack.band)) add(p, `unknown band "${pack.band}"`)
    if (!isStr(pack.packVersion) || !/^\d+\.\d+\.\d+$/.test(pack.packVersion))
      add(p, `packVersion must be semver, got "${pack.packVersion}"`)
    if (!isStr(pack.license)) add(p, 'license missing')
    if (!Array.isArray(pack.lexemes)) {
      add(p, 'lexemes must be an array')
      continue
    }
    if (!Array.isArray(pack.sentences)) {
      add(p, 'sentences must be an array')
      continue
    }

    for (const lex of pack.lexemes) {
      const lp = `${p}/lexeme/${lex.id}`
      if (!isStr(lex.id) || !lex.id.startsWith(`${pack.lang}-`))
        add(lp, `id must start with "${pack.lang}-"`)
      if (lexemeIds.has(lex.id)) add(lp, `duplicate lexeme id "${lex.id}"`)
      lexemeIds.add(lex.id)
      if (!isStr(lex.lemma)) add(lp, 'lemma missing')
      if (!isStrArray(lex.translations) || lex.translations.length === 0)
        add(lp, 'translations must be a non-empty string array')
      if (lex.altForms !== undefined && !isStrArray(lex.altForms))
        add(lp, 'altForms must be a string array when present')
      if (!POS.includes(lex.pos)) add(lp, `unknown pos "${lex.pos}"`)
      if (lex.gender !== undefined && lex.gender !== 'm' && lex.gender !== 'f')
        add(lp, `gender must be m or f, got "${lex.gender}"`)
      if (!BANDS.includes(lex.cefr)) add(lp, `unknown cefr "${lex.cefr}"`)
      else if (lex.cefr !== pack.band)
        add(lp, `cefr "${lex.cefr}" does not match pack band "${pack.band}"`)
      if (typeof lex.freqRank !== 'number' || lex.freqRank < 1)
        add(lp, `freqRank must be a positive number, got ${lex.freqRank}`)
      if (!Array.isArray(lex.exampleSentenceIds) || lex.exampleSentenceIds.length < 1)
        add(lp, 'exampleSentenceIds must have at least one entry')
      if (!Array.isArray(lex.grammarRefs)) add(lp, 'grammarRefs must be an array')
      if (!Array.isArray(lex.tags)) add(lp, 'tags must be an array')
    }

    for (const sent of pack.sentences) {
      const sp = `${p}/sentence/${sent.id}`
      if (!isStr(sent.id) || !sent.id.startsWith(`${pack.lang}-`))
        add(sp, `id must start with "${pack.lang}-"`)
      if (sentenceIds.has(sent.id)) add(sp, `duplicate sentence id "${sent.id}"`)
      sentenceIds.add(sent.id)
      if (!isStr(sent.text)) add(sp, 'text missing')
      if (!isStr(sent.translation)) add(sp, 'translation missing')
      if (!Array.isArray(sent.lexemeIds)) add(sp, 'lexemeIds must be an array')
      if (!Array.isArray(sent.grammarIds)) add(sp, 'grammarIds must be an array')
      if (!BANDS.includes(sent.cefr)) add(sp, `unknown cefr "${sent.cefr}"`)
    }
  }

  for (const topic of grammar) {
    const tp = `${lang}/grammar/${topic.id}`
    if (!isStr(topic.id) || !topic.id.startsWith(`${lang}-`))
      add(tp, `id must start with "${lang}-"`)
    if (topicIds.has(topic.id)) add(tp, `duplicate grammar id "${topic.id}"`)
    topicIds.add(topic.id)
    if (topic.lang !== lang) add(tp, `topic lang "${topic.lang}" differs from corpus "${lang}"`)
    if (!BANDS.includes(topic.cefr)) add(tp, `unknown cefr "${topic.cefr}"`)
    if (!isStr(topic.title)) add(tp, 'title missing')
    if (!isStr(topic.explanationMd)) add(tp, 'explanationMd missing')
    else if (topic.explanationMd.split(/\s+/).length > 150)
      add(tp, `explanationMd over 150 words (${topic.explanationMd.split(/\s+/).length})`)
    if (!Array.isArray(topic.patterns)) add(tp, 'patterns must be an array')
    if (!Array.isArray(topic.prereqIds)) add(tp, 'prereqIds must be an array')
    if (!Array.isArray(topic.examples) || topic.examples.length < 1)
      add(tp, 'examples must have at least one entry')
    else
      for (const [i, ex] of topic.examples.entries()) {
        if (!isStr(ex.text) || !isStr(ex.translation))
          add(`${tp}/examples[${i}]`, 'example needs text and translation')
      }
    if (!Array.isArray(topic.exercises) || topic.exercises.length < 5)
      add(tp, `topics need >= 5 exercises, got ${topic.exercises?.length ?? 0}`)
    else
      for (const [i, ex] of topic.exercises.entries())
        validateExercise(ex, `${tp}/exercises[${i}]`, add)
  }

  // ---- caps ---------------------------------------------------------------
  if (lexemeIds.size > MAX_LEXEMES)
    add(`${lang}`, `lexeme cap exceeded: ${lexemeIds.size} > ${MAX_LEXEMES}`)
  if (sentenceIds.size > MAX_SENTENCES)
    add(`${lang}`, `sentence cap exceeded: ${sentenceIds.size} > ${MAX_SENTENCES}`)
  if (topicIds.size > MAX_TOPICS)
    add(`${lang}`, `grammar topic cap exceeded: ${topicIds.size} > ${MAX_TOPICS}`)

  // ---- pass 2: referential integrity --------------------------------------
  for (const pack of packs) {
    const p = `${pack.lang}/${pack.band}`
    for (const lex of pack.lexemes ?? []) {
      const lp = `${p}/lexeme/${lex.id}`
      for (const sid of lex.exampleSentenceIds ?? [])
        if (!sentenceIds.has(sid)) add(lp, `exampleSentenceId "${sid}" does not resolve`)
      for (const gid of lex.grammarRefs ?? [])
        if (!topicIds.has(gid)) add(lp, `grammarRef "${gid}" does not resolve`)
    }
    for (const sent of pack.sentences ?? []) {
      const sp = `${p}/sentence/${sent.id}`
      for (const lid of sent.lexemeIds ?? [])
        if (!lexemeIds.has(lid)) add(sp, `lexemeId "${lid}" does not resolve`)
      for (const gid of sent.grammarIds ?? [])
        if (!topicIds.has(gid)) add(sp, `grammarId "${gid}" does not resolve`)
      for (const [i, cloze] of (sent.clozeTargets ?? []).entries()) {
        const cp = `${sp}/clozeTargets[${i}]`
        if (!(sent.lexemeIds ?? []).includes(cloze.lexemeId))
          add(cp, `cloze lexemeId "${cloze.lexemeId}" is not in sentence.lexemeIds`)
        if (!isStr(cloze.surfaceForm)) add(cp, 'surfaceForm missing')
        const tokens = (sent.text ?? '').split(/\s+/)
        if (
          !Number.isInteger(cloze.tokenIndex) ||
          cloze.tokenIndex < 0 ||
          cloze.tokenIndex >= tokens.length
        )
          add(cp, `tokenIndex ${cloze.tokenIndex} out of range (${tokens.length} tokens)`)
        else {
          const token = stripPunct(tokens[cloze.tokenIndex] ?? '')
          if (!token.includes(stripPunct(cloze.surfaceForm ?? '')))
            add(cp, `token "${tokens[cloze.tokenIndex]}" does not contain surfaceForm "${cloze.surfaceForm}"`)
        }
      }
    }
  }

  for (const topic of grammar) {
    const tp = `${lang}/grammar/${topic.id}`
    for (const pid of topic.prereqIds ?? [])
      if (!topicIds.has(pid)) add(tp, `prereqId "${pid}" does not resolve`)
  }

  // ---- prereq cycle detection ----------------------------------------------
  const byId = new Map(grammar.map((t) => [t.id, t]))
  const state = new Map<string, 'visiting' | 'done'>()
  const visit = (id: string, trail: string[]): void => {
    if (state.get(id) === 'done') return
    if (state.get(id) === 'visiting') {
      add(`${lang}/grammar/${id}`, `prereq cycle: ${[...trail, id].join(' -> ')}`)
      return
    }
    state.set(id, 'visiting')
    for (const pid of byId.get(id)?.prereqIds ?? [])
      if (byId.has(pid)) visit(pid, [...trail, id])
    state.set(id, 'done')
  }
  for (const topic of grammar) visit(topic.id, [])

  return issues
}

function validateExercise(
  ex: GrammarExercise,
  path: string,
  add: (path: string, message: string) => void,
): void {
  switch (ex.type) {
    case 'transformation':
      if (!isStr(ex.instruction)) add(path, 'transformation needs instruction')
      if (!isStr(ex.prompt)) add(path, 'transformation needs prompt')
      if (!isStrArray(ex.answers) || ex.answers.length < 1)
        add(path, 'transformation needs at least one answer')
      break
    case 'mc': {
      if (!isStr(ex.prompt)) add(path, 'mc needs prompt')
      if (!isStrArray(ex.options) || ex.options.length < 2)
        add(path, 'mc needs at least 2 options')
      else if (
        !Number.isInteger(ex.correctIndex) ||
        ex.correctIndex < 0 ||
        ex.correctIndex >= ex.options.length
      )
        add(path, `mc correctIndex ${ex.correctIndex} out of range`)
      break
    }
    case 'fillBlank':
      if (!isStr(ex.textWithBlank) || !ex.textWithBlank.includes('___'))
        add(path, 'fillBlank text must contain "___"')
      if (!isStrArray(ex.answers) || ex.answers.length < 1)
        add(path, 'fillBlank needs at least one answer')
      break
    case 'ordering': {
      if (!isStrArray(ex.tokens) || ex.tokens.length < 2)
        add(path, 'ordering needs at least 2 tokens')
      if (!isStr(ex.answer)) add(path, 'ordering needs answer')
      else if (isStrArray(ex.tokens)) {
        const a = [...ex.tokens].sort().join(' ')
        const b = ex.answer.split(/\s+/).sort().join(' ')
        if (a !== b) add(path, 'ordering tokens do not reassemble the answer')
      }
      break
    }
    default:
      add(path, `unknown exercise type "${(ex as { type?: string }).type}"`)
  }
}

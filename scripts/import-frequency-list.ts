// Import pipeline stub: scales the hand-authored seed packs to 5k/10k words.
// This is the documented path — the seed stays hand-curated; bulk growth
// comes from corpora through THIS script, never by hand.
//
// Sources (all free):
//   French   words:     Lexique 3.83 (http://www.lexique.org, CC BY-SA) or
//                       OpenSubtitles frequency lists (hermitdave/FrequencyWords)
//   Afrikaans words:    OpenSubtitles frequency lists / Leipzig Corpora (CC BY)
//   Sentences:          Tatoeba exports (https://tatoeba.org/downloads, CC-BY 2.0)
//
// Usage:
//   node scripts/import-frequency-list.ts <lang> <frequency.tsv> <tatoeba.tsv> <out-dir>
//
//   frequency.tsv: "<word>\t<count>" per line, most frequent first
//   tatoeba.tsv:   "<id>\t<lang>\t<text>\t<translation>" per line
//
// What it does today: parses both files, assigns CEFR bands by frequency rank
// (1-1000 a1, 1001-2500 a2, 2501-5000 b1, above b2 — with curated overrides),
// links sentences that contain each lemma, and emits ContentPack JSON per
// band to <out-dir> for review. Deliberately NOT wired into the build:
// imported packs must be reviewed, given translations/altForms, and validated
// (npm run validate:content) before they ship.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Band, ContentPack, Lang, Lexeme, Sentence } from '../src/content/types.ts'

const CURATED_BAND_OVERRIDES: Record<string, Band> = {
  // frequency lies sometimes: rank ~3000 words every A1 course teaches, etc.
  // fill in as review finds them, e.g. "fromage": "a1"
}

function bandForRank(rank: number, lemma: string): Band {
  const override = CURATED_BAND_OVERRIDES[lemma]
  if (override) return override
  if (rank <= 1000) return 'a1'
  if (rank <= 2500) return 'a2'
  if (rank <= 5000) return 'b1'
  return 'b2'
}

function main(): void {
  const [lang, freqPath, tatoebaPath, outDir] = process.argv.slice(2) as [
    Lang,
    string,
    string,
    string,
  ]
  if (!lang || !freqPath || !tatoebaPath || !outDir) {
    console.error(
      'usage: node scripts/import-frequency-list.ts <lang> <frequency.tsv> <tatoeba.tsv> <out-dir>',
    )
    process.exit(1)
  }

  const words = readFileSync(freqPath, 'utf8')
    .split('\n')
    .map((line) => line.split('\t')[0]?.trim())
    .filter((w): w is string => !!w)

  const sentences: Sentence[] = readFileSync(tatoebaPath, 'utf8')
    .split('\n')
    .map((line, i): Sentence | undefined => {
      const [, , text, translation] = line.split('\t')
      if (!text || !translation) return undefined
      return {
        id: `${lang}-sent-${String(10000 + i).padStart(5, '0')}`,
        text,
        translation,
        lexemeIds: [],
        grammarIds: [],
        cefr: 'a1',
      }
    })
    .filter((s): s is Sentence => s !== undefined)

  const byBand = new Map<Band, Lexeme[]>()
  words.forEach((lemma, i) => {
    const rank = i + 1
    const band = bandForRank(rank, lemma)
    const sentence = sentences.find((s) =>
      s.text.toLowerCase().split(/[\s.,!?;:]+/).includes(lemma.toLowerCase()),
    )
    if (!sentence) return // no example sentence -> cannot ship; review queue
    sentence.lexemeIds.push(`${lang}-lex-${String(10000 + rank).padStart(5, '0')}`)
    sentence.cefr = band
    const lexeme: Lexeme = {
      id: `${lang}-lex-${String(10000 + rank).padStart(5, '0')}`,
      lemma,
      translations: ['TODO: translate before shipping'],
      pos: 'noun', // TODO: POS-tag before shipping (Lexique carries POS natively)
      cefr: band,
      freqRank: rank,
      exampleSentenceIds: [sentence.id],
      grammarRefs: [],
      tags: ['imported', 'needs-review'],
    }
    const list = byBand.get(band) ?? []
    list.push(lexeme)
    byBand.set(band, list)
  })

  mkdirSync(outDir, { recursive: true })
  for (const [band, lexemes] of byBand) {
    const pack: ContentPack = {
      schemaVersion: 1,
      lang,
      band,
      packVersion: '0.0.1',
      license: 'imported draft — see script header for source licenses',
      lexemes,
      sentences: sentences.filter((s) => lexemes.some((l) => s.lexemeIds.includes(l.id))),
    }
    const out = join(outDir, `${band}.draft.json`)
    writeFileSync(out, JSON.stringify(pack, null, 2))
    console.log(`${out}: ${pack.lexemes.length} lexemes, ${pack.sentences.length} sentences`)
  }
  console.log('drafts written. Review, translate, POS-tag, then validate before shipping.')
}

main()

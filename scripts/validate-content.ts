// Validates every content pack on disk. Run: npm run validate:content
// (plain node; relies on Node >= 23 native TypeScript type stripping)
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateLanguage } from '../src/content/validate.ts'
import type { ContentPack, GrammarTopic, Lang } from '../src/content/types.ts'

const packsDir = join(dirname(dirname(fileURLToPath(import.meta.url))), 'content/packs')

let failed = false
const langs = (existsSync(packsDir) ? readdirSync(packsDir) : []).filter((d) =>
  existsSync(join(packsDir, d)),
) as Lang[]

if (langs.length === 0) {
  console.error(`no content packs found under ${packsDir}`)
  process.exit(1)
}

for (const lang of langs.sort()) {
  const dir = join(packsDir, lang)
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'))
  const packs: ContentPack[] = []
  let grammar: GrammarTopic[] = []
  for (const file of files.sort()) {
    const parsed = JSON.parse(readFileSync(join(dir, file), 'utf8'))
    if (file === 'grammar.json') grammar = parsed
    else packs.push(parsed)
  }

  const issues = validateLanguage(packs, grammar)
  const lexemes = packs.reduce((n, p) => n + p.lexemes.length, 0)
  const sentences = packs.reduce((n, p) => n + p.sentences.length, 0)
  const summary = `${lang}: ${lexemes} lexemes, ${sentences} sentences, ${grammar.length} topics`

  if (issues.length === 0) {
    console.log(`ok   ${summary}`)
  } else {
    failed = true
    console.error(`FAIL ${summary} — ${issues.length} issue(s):`)
    for (const issue of issues) console.error(`  ${issue.path}: ${issue.message}`)
  }
}

process.exit(failed ? 1 : 0)

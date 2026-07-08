import type { GrammarExercise, GrammarTopic, Lexeme, Sentence } from '../content/types'
import type { ContentStore } from '../content/store'
import type { QueueItem, SessionRow } from '../db/schema'
import { pick, shuffle } from '../lib/prng'
import { pickDistractors } from './distractors'
import { grammarExerciseFor, itemRng } from './exercisePicker'

/**
 * Everything a renderer or grader needs for one queue slot. Assembly is a
 * pure function of (session.seed, item, index, content), so the player and
 * the grader always see the identical exercise, before and after a reload.
 */
export interface AssembledExercise {
  exerciseType: QueueItem['exerciseType']
  /** Main prompt line (lemma, English source, question, cloze text, ...). */
  prompt: string
  instruction?: string
  options?: string[]
  /** The option text that counts as correct (mc-like exercises). */
  correctText?: string
  /** Accepted typed answers (typed exercises). */
  accepted?: string[]
  /** Shuffled tokens to order (ordering exercises). */
  tokens?: string[]
  /** Canonical answer for display in feedback. */
  displayAnswer: string
  hint?: string
  /** Text TTS should speak, where audio applies. */
  audioText?: string
  feedback?: string
  lexeme?: Lexeme
  topic?: GrammarTopic
  sentence?: Sentence
  /** Flashcard back side. */
  back?: string
}

export function assembleExercise(
  item: QueueItem,
  index: number,
  session: SessionRow,
  store: ContentStore,
): AssembledExercise {
  const rng = itemRng(session.seed, item.itemId, index)
  const lexeme = store.lexemeById(item.itemId)
  const topic = store.grammarById(item.itemId)

  const cardType = item.cardId?.split(':')[2] ?? 'recognition'

  switch (item.exerciseType) {
    case 'presentation': {
      if (topic) {
        return {
          exerciseType: 'presentation',
          prompt: topic.title,
          displayAnswer: topic.title,
          topic,
        }
      }
      const sentence = lexeme ? store.sentenceById(lexeme.exampleSentenceIds[0] ?? '') : undefined
      return {
        exerciseType: 'presentation',
        prompt: lexeme?.lemma ?? item.itemId,
        displayAnswer: lexeme?.translations[0] ?? '',
        hint: lexeme?.pronunciationHint,
        audioText: lexeme?.lemma,
        lexeme,
        sentence,
      }
    }

    case 'mc': {
      if (topic) {
        const authored = grammarExerciseFor(topic, 'mc', session.seed, index) as
          | Extract<GrammarExercise, { type: 'mc' }>
          | undefined
        if (authored) {
          const correctText = authored.options[authored.correctIndex] ?? ''
          return {
            exerciseType: 'mc',
            prompt: authored.prompt,
            options: shuffle(rng, authored.options),
            correctText,
            displayAnswer: correctText,
            feedback: authored.feedback,
            topic,
          }
        }
      }
      // recognition MC: see the L2 word, pick the meaning
      const target = lexeme!
      const distractors = pickDistractors(target, store, rng)
      const correctText = target.translations[0] ?? ''
      return {
        exerciseType: 'mc',
        prompt: target.lemma,
        options: shuffle(rng, [correctText, ...distractors.map((d) => d.translations[0] ?? '')]),
        correctText,
        displayAnswer: correctText,
        audioText: target.lemma,
        lexeme: target,
      }
    }

    case 'listeningMC': {
      // hear the L2 word (or read it without TTS), pick the meaning
      const target = lexeme!
      const distractors = pickDistractors(target, store, rng)
      const correctText = target.translations[0] ?? ''
      return {
        exerciseType: 'listeningMC',
        prompt: target.lemma,
        options: shuffle(rng, [correctText, ...distractors.map((d) => d.translations[0] ?? '')]),
        correctText,
        displayAnswer: `${target.lemma} — ${correctText}`,
        audioText: target.lemma,
        lexeme: target,
      }
    }

    case 'flashcard': {
      const target = lexeme!
      if (cardType === 'production') {
        return {
          exerciseType: 'flashcard',
          prompt: target.translations[0] ?? '',
          back: target.lemma,
          displayAnswer: target.lemma,
          audioText: target.lemma,
          lexeme: target,
        }
      }
      return {
        exerciseType: 'flashcard',
        prompt: target.lemma,
        back: target.translations.join(', '),
        displayAnswer: target.translations[0] ?? '',
        audioText: target.lemma,
        lexeme: target,
      }
    }

    case 'typeTranslation': {
      const target = lexeme!
      return {
        exerciseType: 'typeTranslation',
        prompt: target.translations[0] ?? '',
        instruction: 'Type the translation',
        accepted: [target.lemma, ...(target.altForms ?? [])],
        displayAnswer: target.lemma,
        audioText: target.lemma,
        lexeme: target,
      }
    }

    case 'cloze': {
      const target = lexeme!
      const candidates = store.clozeSentencesFor(target.id)
      const sentence = pick(rng, candidates)
      const targetCloze = sentence.clozeTargets!.find((c) => c.lexemeId === target.id)!
      const tokens = sentence.text.split(/\s+/)
      const blanked = tokens
        .map((t, i) => (i === targetCloze.tokenIndex ? '___' : t))
        .join(' ')
      return {
        exerciseType: 'cloze',
        prompt: blanked,
        instruction: 'Fill in the blank',
        accepted: [targetCloze.surfaceForm, ...(target.altForms ?? [])],
        displayAnswer: targetCloze.surfaceForm,
        hint: sentence.translation,
        audioText: sentence.text,
        lexeme: target,
        sentence,
      }
    }

    case 'fillBlank': {
      const authored = grammarExerciseFor(topic!, 'fillBlank', session.seed, index) as
        | Extract<GrammarExercise, { type: 'fillBlank' }>
        | undefined
      return {
        exerciseType: 'fillBlank',
        prompt: authored?.textWithBlank ?? '',
        instruction: 'Fill in the blank',
        accepted: authored?.answers ?? [],
        displayAnswer: authored?.answers[0] ?? '',
        hint: authored?.hint,
        topic,
      }
    }

    case 'ordering': {
      const authored = grammarExerciseFor(topic!, 'ordering', session.seed, index) as
        | Extract<GrammarExercise, { type: 'ordering' }>
        | undefined
      return {
        exerciseType: 'ordering',
        prompt: 'Put the words in order',
        tokens: shuffle(rng, authored?.tokens ?? []),
        accepted: [authored?.answer ?? ''],
        displayAnswer: authored?.answer ?? '',
        topic,
      }
    }

    case 'transformation': {
      const authored = grammarExerciseFor(topic!, 'transformation', session.seed, index) as
        | Extract<GrammarExercise, { type: 'transformation' }>
        | undefined
      return {
        exerciseType: 'transformation',
        prompt: authored?.prompt ?? '',
        instruction: authored?.instruction,
        accepted: authored?.answers ?? [],
        displayAnswer: authored?.answers[0] ?? '',
        topic,
      }
    }

    case 'writing': {
      const target = lexeme
      return {
        exerciseType: 'writing',
        prompt: target ? `Write two or three sentences using "${target.lemma}".` : 'Write a few sentences.',
        instruction: 'Open writing practice — not graded, just do it',
        displayAnswer: '',
        lexeme: target,
      }
    }

    case 'speaking': {
      const target = lexeme
      const sentence = target ? store.sentenceById(target.exampleSentenceIds[0] ?? '') : undefined
      return {
        exerciseType: 'speaking',
        prompt: sentence?.text ?? target?.lemma ?? '',
        instruction: 'Record yourself, compare, self-assess',
        displayAnswer: sentence?.translation ?? '',
        audioText: sentence?.text ?? target?.lemma,
        lexeme: target,
        sentence,
      }
    }
  }
}

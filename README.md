# Lingua

Eine mobile-first Sprachlern-PWA für Französisch und Afrikaans: echtes Spaced Repetition (FSRS),
Häufigkeits-Vokabular zuerst, aktives Erinnern in jeder Übung. Kein Backend, keine Accounts, kein
App Store, alles läuft auf dem Gerät.

A mobile-first language-learning PWA for French and Afrikaans, built around real spaced repetition
(FSRS), high-frequency vocabulary first, and active recall in every exercise. No backend, no
accounts, no app store: everything runs on the device, progress lives in IndexedDB, and it installs
straight from Safari.

Live demo: `lingua.oliverhoffmann.net` (private, password-protected — access on request).

## Screens

<p align="center">
  <img src="docs/screenshots/01-home.png" width="30%" alt="Home: today's queue, streak, words met, estimated level">
  <img src="docs/screenshots/03-session.png" width="30%" alt="A listening exercise: listen, then pick the meaning">
  <img src="docs/screenshots/02-progress.png" width="30%" alt="Progress: accuracy by skill, retention, consistency">
</p>

## What it does

- Real FSRS spaced repetition (`ts-fsrs`), scheduling every card on the device
- CEFR-structured content from A1 to B2: vocabulary plus a full grammar syllabus
- Ten exercise types: multiple choice, flashcard, listening MC, type-the-translation, cloze, and
  the grammar drills (fill-blank, ordering, transformation) with presentation intros
- A session planner that interleaves new intros, reviews, and grammar, throttles new items against
  the review backlog, and adapts to a casual, serious, or intensive intensity
- Installs as a PWA, works offline, and exports all progress to a single backup file

## Content in this repo

The full app carries around 7,000 lexemes (French and Afrikaans, A1 to B2). **This public repo
ships a small A1 demo pack** (150 seed words per language plus the full grammar syllabus) so the app
runs and the test suite passes out of the box. The full multi-band packs are not distributed here:
their French CEFR banding leans on a source licensed for non-commercial use only, so those packs
stay in the private build. Each pack states its sources in its `license` field.

## Run it

Needs Node 23+ (the content scripts rely on native TypeScript type stripping; Node 24 recommended).

```bash
npm install
npm run dev            # dev server, http://localhost:5173
```

Quality gates:

```bash
npm test                  # engine + session suite (150 tests)
npm run validate:content  # schema and referential integrity of the packs
npm run build             # type check, production build, service worker
```

`npm run gen:demo` regenerates `public/demo-data.json` (sample study history, loadable from
Settings) against whatever packs are on disk.

## Install on the phone

Build and preview over your LAN, open the printed URL on the phone in Safari, then Share ->
**Add to Home Screen**. Do the onboarding inside the installed app (iOS keeps browser-tab storage
and home-screen-app storage separate). Progress stays on the device; Settings -> Export backup is
the way to move between devices.

## Where things live

- `content/packs/{fr,af}/` — the content packs (A1 demo here), validated by
  `scripts/validate-content.ts`
- `src/` — the engine (`content`, `srs`, `session`, `analytics`, `lib`: React-free and tested) and
  the UI (`views`, `exercises`, `ui`)
- `docs/VERIFICATION.md` — the manual verification checklist for the required flows

## How it was built

I did the concept, the learning design, the product decisions, and the sign-off myself; the
implementation was written together with AI coding agents (Claude Code and Codex).

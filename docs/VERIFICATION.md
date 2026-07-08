# Lingua — verification checklist

Verified 2026-07-06 on the production build (`npm run build`) of the full seed packs
(300 lexemes / 20 grammar topics / 150 sentences per language, `npm run validate:content`
exit 0). Browser checks ran through the Playwright smoke (`npm run test:e2e`,
`e2e/smoke.spec.ts`) against `vite preview` at iPhone viewport — 390x844, DPR 3, mobile
UA, touch enabled. Engine invariants are covered by the vitest suite (150 tests,
`npm test` exit 0).

## The 7 required flows — pass at iPhone viewport

- [x] **1. Onboarding** — install-first instructions shown before any data entry;
  language -> level -> intensity; profile persisted; lands on the home dashboard.
  (`smoke.spec.ts` flow 1; storage.persist() is called after onboarding.)
- [x] **2. Choose language** — French/Afrikaans choice during onboarding creates the
  right per-language profile and drives the home header. (flow 1/2)
- [x] **3. Complete lesson** — a full casual session end-to-end: presentations, both
  recognition MCs per new word, grammar intro + exercises, feedback banners, summary
  screen with accuracy/new words/minutes. (flow 3, runs to "Session done")
- [x] **4. Review due cards** — with 60 days of imported history, the planner queues a
  due-review backlog (74-item queue observed) and the player serves review exercises.
  (flow 4, after loading demo data through the normal import path)
- [x] **5. View analytics** — estimated CEFR level with % toward the next band, path to
  B2, accuracy by skill, retention by band, consistency heatmap, response times, weak
  items all render from imported demo history; library browse + search render both
  languages' content. (flow 5)
- [x] **6. Switch language** — settings switch to Afrikaans keeps separate progress and
  re-renders home from the Afrikaans profile. (flow 6)
- [x] **7. Resume after reload** — leaving mid-session and reloading the page offers
  "Resume session"; resuming continues at the persisted cursor (position > 1 asserted),
  not at the start. (flow 7; also covered by a fake-indexeddb integration test)
- [x] **Offline reload** — with the service worker active, going offline and reloading
  serves the full app from precache (all content packs are precached build chunks).
  (end of smoke; `vite preview` on localhost)

Also verified in the suite rather than the browser: one FSRS update per card per session,
retry re-queue positions and leech cap, backlog throttle, interleaver constraints, streak
and day-stat rollups, export -> wipe -> import roundtrip.

## Device-only checks — NOT verified (no physical iPhone in this run)

Per guardrail 8 these stay unchecked until someone runs them on the real device after
deploying to GitHub Pages:

- [ ] Add to Home Screen from Safari; app opens standalone (no browser chrome), portrait,
  with the Lingua icon (180x180 apple-touch-icon) and splash background
- [ ] Home-screen app storage is separate from the Safari tab (onboard inside the
  installed app; export/import bridges if onboarded in the wrong context)
- [ ] `navigator.storage.persist()` grant state on iOS
- [ ] French TTS voice: audio plays only on tap, first tap warm-up works, voice quality
  acceptable, `speechSynthesis.cancel()` fires when backgrounding the app
- [ ] Afrikaans TTS absence: listening exercises render the reading variant with the
  "no Afrikaans voice on this device" notice; no silent failures
- [ ] Microphone record-and-compare on device (MediaRecorder permissions, playback)
- [ ] Silent-switch behavior for TTS audio
- [ ] Keyboard: no zoom-on-focus (16px inputs), answer inputs stay visible above the
  keyboard, autocapitalize/autocorrect stay off
- [ ] Safe-area insets on a notched device (tab bar, session header, feedback banner)
- [ ] Offline behavior of the installed standalone app (not just Safari/localhost)
- [ ] Service worker update toast appears on a new deploy; "Reload now" applies it

## How to re-run everything

```bash
# from the repo root
npm run validate:content   # content integrity (both languages)
npm test                   # engine suite (150 tests)
npm run build              # type check + build + SW precache
npm run test:e2e           # the 7 flows at iPhone viewport against the build
```

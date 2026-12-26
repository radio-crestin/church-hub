---
name: release-notes
description: Write a Church Hub version's release notes in plain English, have Codex translate them into Romanian, and make the two "What's new" videos, before bumping it (scripts/release.sh refuses a version without them). Use when cutting a release, when release.sh says "no release notes for vX.Y.Z yet" or "is not ready", or when asked to write or fix the release notes of a version.
---

# release-notes

What people read and watch about a version, in English and Romanian:

- **The "What's new" window**, on the first start after the update and from Settings > About: a few **highlights**, a **video** that shows them, and a link to the full notes in Settings > About.
- **The full notes**, in Settings > About and on the updates page before they install: `features` and `bugFixes`.

You, the agent cutting the release, write the English; **Codex makes the Romanian translation**; the videos are filmed and voiced on this computer. No API key is needed. All of it goes on the version's GitHub release, the words in its body and the videos in its files; the hub copies it, and the app reads it there (`docs/release-downloads.md`). `scripts/release.sh` refuses to bump a version until everything is there.

## Steps

1. **Read what changed** since the last tag, subjects and bodies: `git log --no-merges --format='%s%n%n%b%n-----' $(git describe --tags --abbrev=0 --match 'v[0-9]*')..HEAD`. Open a PR or the code when a subject doesn't say what a person would notice.
2. **Write the English** of the version in `app/apps/client/src/features/release-notes/written-notes.json` (keep the others):
   ```json
   {
     "0.1.119": {
       "en": {
         "highlights": [{ "title": "…", "text": "…" }],
         "features": ["…"],
         "bugFixes": ["…"]
       },
       "ro": { "highlights": [], "features": [], "bugFixes": [] }
     }
   }
   ```
3. **Write the video** in `app/apps/client/scripts/whats-new/scenes.ts`, replacing the last version's: its `version`, and a scene for each highlight. Each has the line the voice says (`say.en`) and a `film` that shows it in the running app, on the demo church of `screenshot-demo.ts`. Mark the best looking one `isPoster`: its last frame is the picture before the video plays.
4. **Have Codex translate** every English text, the notes and the `say` lines, into Romanian, with the prompt below: in Superfactory with the `codex_agent` tool, elsewhere with `codex exec "<prompt>"`. Never translate them yourself and never use another model. Put its answer in the `ro` lists and in `say.ro` as it is, then read it: something wrong or unnatural goes back to Codex with what is wrong.
5. **Make the videos**, from `app/`: `bun apps/client/scripts/whats-new/make-videos.ts <version>`. It takes about three minutes, needs `ffmpeg` and `uv`, and writes each video's length in `written-notes.json`. The videos wait in this computer's cache for step 7.
6. **Watch both** videos to the end (the script says where they are; `analyse_video`, where there is one, watches them for you): each line is said right (a name the Romanian voice misreads is spelled as it sounds in `speak.py`), it matches what is on screen, nothing is cut or covered. To film one scene again: `… make-videos.ts <version> <scene>`. After changing only words (a highlight or a line): `… make-videos.ts <version> --keep-clips`.
7. **Commit** the JSON and `scenes.ts` on the release branch and run `./scripts/release.sh <patch|x.y.z>`. It checks all of the above and regenerates CHANGELOG.md, whose section the release CI copies into the GitHub release. After the merge, `./scripts/release.sh tag` puts the videos on the release, so run it on this same computer; `promote` refuses a release without them.

A video found wrong after `tag` is replaced with `bun app/scripts/release/whatsNew.ts upload <version>`, after making it again; the app takes the new one.

## The prompt for Codex

```
Translate the texts below from English to Romanian for Church Hub, an app a church uses to show songs and Bible verses on the projector. Who reads them: volunteers at the church's computer, not technical people.

- Short, natural Romanian, as you would say it to a friend from church; not word for word, no English calques.
- Speak to the reader with "tu" (poți, vezi), as the app does.
- Diacritics with a comma below (ș ț), never the cedilla.
- The app's own words: cântare (never cântec), strofă, verset, program, slide, ecran, previzualizare, proiector, transmisiune, Mixer.
- A highlight's title has at most 6 words and its text at most 15.
- The lines under "say" are read aloud: whole spoken sentences, no abbreviations or symbols, "punct ro" for ".ro", about as long as the English.

Read or change no file and run no command. Answer only with the same JSON, translated.

<the English highlights, features, bugFixes and say lines, as JSON>
```

## What to write

- The readers are church volunteers at the projection desk, not developers.
- `highlights`: the 3 to 6 changes most worth knowing, the best first; fewer for a small fix. A title of a few words ("Quick edit of a screen") and one short sentence on what they can do now. They are the list in the window and the captions of the video.
- `features`: what is new or works better, one short sentence each, saying what they can now do.
- `bugFixes`: what was wrong and now works, one short sentence each, saying what they will notice.
- `say`: one or two short sentences for each scene, a little more spoken than the highlight. The whole video stays under a minute and a half.
- Leave out what they never see: tests, CI, builds, refactors, developer tooling, review builds, agents, task IDs (T-123, CH-45), file and function names. Merge commits about the same change into one item. Most important first, at most 12 per list; an empty list when there is nothing.
- Film only the demo church's data: no real names, no church's own songs or settings.

#!/usr/bin/env bun
/**
 * Makes the videos of a version's "What's new" window, in English and
 * Romanian: each scene of scenes.ts filmed in the running app, its highlight
 * as the caption, its line said by a voice on this computer.
 *
 *   bun apps/client/scripts/whats-new/make-videos.ts <version> [scene…]
 *   bun apps/client/scripts/whats-new/make-videos.ts <version> --keep-clips
 *
 * From app/. With scene ids it films only those again, with --keep-clips
 * none; the lines and captions are always made anew. The videos and their
 * pictures go to the user's cache (videosDir), where scripts/release.sh
 * takes them from; their lengths go in written-notes.json. It needs ffmpeg
 * and uv. The release-notes skill says when to run it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'

import { startDemoServer } from './demoServer'
import { drawCaption, drawTitle } from './drawFrames'
import { type Clip, filmScene } from './filmScene'
import { joinVideo, type Section, savePoster, secondsOf } from './joinVideo'
import { missingTools, runTool } from './runTool'
import { videoScript } from './scenes'
import { speak } from './speak'
import type { Language, Scene } from './types'
import { captionsOf, LANGUAGES, MADE_FROM_FILE } from './videoFiles'
import { videosDir, whatsNewCacheDir } from './videosDir'
import {
  readWrittenNotes,
  WRITTEN_NOTES_FILE,
} from '../../../../scripts/written-notes-file'
import type { Highlight } from '../../src/features/release-notes/types'
import en from '../../src/i18n/locales/en/releaseNotes.json' with {
  type: 'json',
}
import ro from '../../src/i18n/locales/ro/releaseNotes.json' with {
  type: 'json',
}
import { newSignedInPage, seedDemo } from '../screenshot-demo'
import { ensureBuild } from '../test-run/ensureBuild'

const {
  values: { 'keep-clips': keepClips },
  positionals: [version = '', ...sceneIds],
} = parseArgs({
  allowPositionals: true,
  options: { 'keep-clips': { type: 'boolean', default: false } },
})
const { intro, scenes } = videoScript
const TITLES = { en: en.whatsNew.title, ro: ro.whatsNew.title }

/** Each language's highlights, once everything the videos need is there. */
function readHighlights(): Record<Language, Highlight[]> {
  if (version !== videoScript.version)
    throw new Error(
      `scenes.ts is about v${videoScript.version}: write v${version}'s scenes first`,
    )
  const missing = missingTools()
  if (missing.length) throw new Error(`install ${missing.join(' and ')} first`)
  const unknown = sceneIds.filter((id) => !scenes.some((s) => s.id === id))
  if (unknown.length) throw new Error(`no scene ${unknown.join(', ')}`)

  const notes = readWrittenNotes()[version]
  if (!notes?.en.highlights || !notes.ro.highlights)
    throw new Error(`v${version} has no highlights in ${WRITTEN_NOTES_FILE}`)
  const shown = scenes.map(({ highlight }) => highlight).sort((a, b) => a - b)
  for (const { highlights } of [notes.en, notes.ro]) {
    if (
      highlights?.some((_, i) => shown[i] !== i) ||
      !highlights?.[shown.length - 1]
    )
      throw new Error('scenes.ts needs one scene for each highlight')
  }
  return { en: notes.en.highlights, ro: notes.ro.highlights }
}

const outDir = videosDir(version)
const workDir = join(outDir, 'parts')
const work = (name: string) => join(workDir, name)

/** The scenes' clips in one language, filmed on a church hub of its own. */
async function filmLanguage(language: Language): Promise<Map<Scene, Clip>> {
  const clips = new Map<Scene, Clip>()
  const cutsFile = (scene: Scene) => work(`${scene.id}-${language}.json`)
  const toFilm = scenes.filter(
    (scene) =>
      (!sceneIds.length && !keepClips) ||
      sceneIds.includes(scene.id) ||
      !existsSync(cutsFile(scene)),
  )
  if (toFilm.length) {
    const server = await startDemoServer(work(`server-${language}.log`))
    const browser = await chromium.launch()
    try {
      const operator = await newSignedInPage(
        browser,
        { theme: 'dark', language },
        { baseURL: server.url },
      )
      const api = operator.request
      const demo = await seedDemo(api)
      for (const scene of toFilm) {
        const file = work(`${scene.id}-${language}.webm`)
        const clip = await filmScene(scene, {
          ...{ browser, baseURL: server.url, api, demo, language, file },
          filesDir: server.filesDir,
        })
        writeFileSync(cutsFile(scene), JSON.stringify(clip))
        say(`filmed ${scene.id} (${language})`)
      }
    } finally {
      await browser.close()
      await server.stop()
    }
  }
  for (const scene of scenes)
    clips.set(scene, JSON.parse(readFileSync(cutsFile(scene), 'utf8')) as Clip)
  return clips
}

/** The title and the captions, and every line said. */
async function drawAndSpeak(highlights: Record<Language, Highlight[]>) {
  const browser = await chromium.launch()
  const drawn = LANGUAGES.flatMap((language) => [
    drawTitle(
      browser,
      TITLES[language].replace('{{version}}', version),
      work(`intro-${language}.png`),
    ),
    ...scenes.map(({ id, highlight }) =>
      drawCaption(
        browser,
        highlights[language][highlight]!,
        work(`${id}-${language}.png`),
      ),
    ),
  ])
  const lines = LANGUAGES.flatMap((language) =>
    [{ id: 'intro', say: intro }, ...scenes].map((spoken) => ({
      language,
      text: spoken.say[language],
      file: work(`${spoken.id}-${language}.wav`),
    })),
  )
  await Promise.all([
    ...drawn,
    speak(lines, { workDir, voicesDir: join(whatsNewCacheDir(), 'voices') }),
  ])
  await browser.close()
}

/** One language's video and picture; its length in seconds. */
async function make(language: Language, clips: Map<Scene, Clip>) {
  const section = (id: string): Section => ({
    id: `${id}-${language}`,
    picture: work(`${id}-${language}.png`),
    voice: work(`${id}-${language}.wav`),
  })
  const file = join(outDir, `whats-new-${language}.mp4`)
  const inOrder = [...scenes].sort((a, b) => a.highlight - b.highlight)
  await joinVideo(
    [
      section('intro'),
      ...inOrder.map((scene) => ({
        ...section(scene.id),
        clip: { ...clips.get(scene)!, speed: scene.speed ?? 1 },
      })),
    ],
    { workDir, file },
  )
  const poster = scenes.find(({ isPoster }) => isPoster) ?? scenes[0]!
  await savePoster(
    clips.get(poster)!,
    join(outDir, `whats-new-${language}.jpg`),
  )
  return Math.round(await secondsOf(file))
}

const say = (text: string) => process.stdout.write(`[whats-new] ${text}\n`)

const highlights = readHighlights()
mkdirSync(workDir, { recursive: true })
ensureBuild('client')
const [clips] = await Promise.all([
  Promise.all(LANGUAGES.map(filmLanguage)),
  drawAndSpeak(highlights),
])
say('joining the videos')
const seconds: number[] = []
for (const [i, language] of LANGUAGES.entries())
  seconds.push(await make(language, clips[i]!))

const all = readWrittenNotes()
const notes = all[version]!
LANGUAGES.forEach((language, i) => {
  notes[language].videoSeconds = seconds[i]
})
writeFileSync(WRITTEN_NOTES_FILE, `${JSON.stringify(all, null, 2)}\n`)
// JSON.stringify gives a short list a line per entry, which lint refuses.
await runTool('bun', ['x', 'biome', 'format', '--write', WRITTEN_NOTES_FILE])
writeFileSync(join(outDir, MADE_FROM_FILE), captionsOf(notes))
say(`made ${seconds.map((s, i) => `${LANGUAGES[i]} ${s} s`).join(', ')}`)
say(`watch both before the release: ${outDir}`)

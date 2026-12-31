import { renameSync } from 'node:fs'
import { dirname } from 'node:path'
import type { APIRequestContext, Browser } from '@playwright/test'

import { handOn, showCursor } from './hand'
import { secondsOf } from './joinVideo'
import { CLIP_SIZE } from './sizes'
import type { Language, Scene } from './types'
import { stopMusic } from '../../e2e/helpers/stop-music'
import { type Demo, newSignedInPage, stopPresenting } from '../screenshot-demo'

export interface Clip {
  file: string
  /** The part of the recording to keep, in seconds. */
  from: number
  to: number
}

/** Films one scene in one language, in a browser window of its own. */
export async function filmScene(
  scene: Scene,
  {
    browser,
    baseURL,
    api,
    demo,
    filesDir,
    language,
    file,
  }: {
    browser: Browser
    baseURL: string
    api: APIRequestContext
    demo: Demo
    filesDir: string
    language: Language
    /** Where the recording goes (.webm). */
    file: string
  },
): Promise<Clip> {
  const page = await newSignedInPage(
    browser,
    { theme: 'dark', language },
    {
      baseURL,
      viewport: CLIP_SIZE,
      recordVideo: { dir: dirname(file), size: CLIP_SIZE },
    },
  )
  const opened = Date.now()
  const seconds = () => (Date.now() - opened) / 1000
  const context = page.context()
  await showCursor(context)
  let from: number | null = null
  let to: number | null = null
  try {
    await scene.film({
      page,
      api,
      demo,
      filesDir,
      language,
      hand: handOn(page),
      start: () => {
        from = seconds()
      },
      stop: () => {
        to = seconds()
      },
    })
  } catch (error) {
    const shot = file.replace(/\.webm$/, '-failed.png')
    await page.screenshot({ path: shot })
    throw new Error(`scene ${scene.id} (${language}) failed, see ${shot}`, {
      cause: error,
    })
  }
  if (from === null) throw new Error(`scene ${scene.id} never called start()`)
  to ??= seconds()
  // Nothing plays or shows on into the next scene.
  await stopMusic(page)
  await stopPresenting(api)
  const recording = page.video()
  await context.close()
  if (!recording) throw new Error(`scene ${scene.id} was not recorded`)
  renameSync(await recording.path(), file)
  const filmed = await secondsOf(file)
  // The last moments may not be drawn, but a whole second is never missing.
  if (filmed < to - 1)
    throw new Error(
      `scene ${scene.id} (${language}) is filmed for ${filmed} s, but was shown until ${to} s: open its page before a long wait`,
    )
  return { file, from, to }
}

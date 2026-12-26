import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { MOVING_BACKGROUNDS, type MovingBackground } from './movingBackgrounds'
import type { MovingBackgroundState } from './types'
import { downloadChecked } from '../../../utils/downloadChecked'
import { createLogger } from '../../../utils/logger'
import { getDatabasePath } from '../../../utils/paths'
import { broadcastMovingBackground } from '../../../websocket'
import { HUB_URL } from '../../backend/hubUrl'

const logger = createLogger('theme-backgrounds')

/** The pages are told how far a download is this often. */
const TELL_EVERY_MS = 300
/** A screen asking again and again tries a failed download this often. */
const TRY_AGAIN_MS = 30_000

/** The downloads going on, by name: one per file, and how far it is in bytes. */
const running = new Map<string, Promise<void>>()
const received = new Map<string, number>()
/** When a download last failed, by name. */
const failed = new Map<string, number>()

/** As the public web app publishes it (themeBackgroundsBuild.ts): named by its content. */
const publishedName = ({ name, sha256 }: MovingBackground) =>
  `${name}-${sha256.slice(0, 8)}.mp4`

/** Beside the gallery, next to the database: kept over updates. */
const pathOf = (background: MovingBackground) =>
  join(
    dirname(getDatabasePath()),
    'media',
    'theme-backgrounds',
    publishedName(background),
  )

/** On the hub, or at CHURCH_HUB_THEME_BACKGROUNDS_URL (the e2e suite's stand-in). */
const urlOf = (background: MovingBackground) =>
  `${
    process.env.CHURCH_HUB_THEME_BACKGROUNDS_URL ??
    `${HUB_URL}/assets/theme-backgrounds`
  }/${publishedName(background)}`

const find = (name: string) =>
  MOVING_BACKGROUNDS.find((known) => known.name === name)

function stateOf(background: MovingBackground): MovingBackgroundState {
  const { name, size } = background
  const bytes = received.get(name)
  if (bytes !== undefined) {
    return { name, size, status: 'downloading', progress: bytes / size }
  }
  if (existsSync(pathOf(background))) {
    return { name, size, status: 'ready', progress: 1 }
  }
  const status = failed.has(name) ? 'failed' : 'online'
  return { name, size, status, progress: 0 }
}

/** Where each moving background is: online, on its way, or on this PC. */
export function getMovingBackgroundStates(): MovingBackgroundState[] {
  return MOVING_BACKGROUNDS.map(stateOf)
}

async function download(background: MovingBackground): Promise<void> {
  const { name } = background
  const tell = () => broadcastMovingBackground(stateOf(background))
  // A screen that keeps asking while the PC is offline is told of once.
  const again = failed.delete(name)
  received.set(name, 0)
  tell()
  const telling = setInterval(tell, TELL_EVERY_MS)
  try {
    const path = pathOf(background)
    await mkdir(dirname(path), { recursive: true })
    await downloadChecked(
      { url: urlOf(background), sha256: background.sha256 },
      path,
      (bytes) => received.set(name, bytes),
    )
    logger.info(`Moving background ${name} downloaded`)
  } catch (error) {
    failed.set(name, Date.now())
    logger[again ? 'debug' : 'warning'](
      `Moving background ${name} not downloaded: ${error}`,
    )
  } finally {
    clearInterval(telling)
    received.delete(name)
    running.delete(name)
    tell()
  }
}

/**
 * Downloads a moving background a church chose, unless it is here, and
 * answers where it is once that ended: `ready` or `failed`. The pages hear
 * how it goes meanwhile (`moving_background`). Null for a name that isn't one.
 */
export async function downloadMovingBackground(
  name: string,
): Promise<MovingBackgroundState | null> {
  const background = find(name)
  if (!background) return null
  if (!existsSync(pathOf(background))) {
    let ended = running.get(name)
    if (!ended) {
      ended = download(background)
      running.set(name, ended)
    }
    await ended
  }
  return stateOf(background)
}

/**
 * The file of a moving background a screen shows; null while it isn't here,
 * and its download starts (again, a while after it failed). Undefined for a
 * name that isn't one.
 */
export function shownMovingBackground(name: string): string | null | undefined {
  const background = find(name)
  if (!background) return undefined
  const path = pathOf(background)
  if (existsSync(path)) return path
  if (Date.now() - (failed.get(name) ?? 0) >= TRY_AGAIN_MS) {
    void downloadMovingBackground(name)
  }
  return null
}

import { join } from 'node:path'

import {
  THEME_BACKGROUND_FILE_REGEX,
  THEME_BACKGROUND_MIME_TYPES,
} from './constants'
import { getThemeBackgroundsDir } from './getThemeBackgroundsDir'
import { shownMovingBackground } from './movingBackgroundDownloads'
import { BackgroundMediaError } from '../../background-media/BackgroundMediaError'
import { serveMediaFile } from '../../background-media/serveMediaFile'

/**
 * Serves a built-in theme's background (Range aware, for WebKit's video).
 * Throws {@link BackgroundMediaError} 400 for a name outside the folder, 404
 * when it isn't there, 503 while a moving background isn't on this PC yet:
 * asking for it downloads it.
 */
export function serveThemeBackground(
  fileName: string,
  rangeHeader: string | null,
  headOnly: boolean,
): Promise<Response> {
  const match = fileName.match(THEME_BACKGROUND_FILE_REGEX)
  if (!match) {
    throw new BackgroundMediaError(400, 'Invalid theme background name')
  }
  const moving = fileName.endsWith('.mp4')
    ? shownMovingBackground(fileName.slice(0, -'.mp4'.length))
    : undefined
  if (moving === null) {
    throw new BackgroundMediaError(503, 'Moving background not downloaded yet')
  }
  return serveMediaFile(
    moving ?? join(getThemeBackgroundsDir(), fileName),
    THEME_BACKGROUND_MIME_TYPES[match[1] as string] as string,
    rangeHeader,
    headOnly,
  )
}

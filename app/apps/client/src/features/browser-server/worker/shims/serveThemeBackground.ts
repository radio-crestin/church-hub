import { fetchShippedFile } from './fetchShippedFile'
import themeBackgrounds from 'virtual:theme-backgrounds'
import { BackgroundMediaError } from '../../../../../../server/src/service/background-media/BackgroundMediaError'
import { THEME_BACKGROUND_FILE_REGEX } from '../../../../../../server/src/service/slide-templates/theme-backgrounds/constants'

/**
 * `service/slide-templates/theme-backgrounds/serveThemeBackground.ts` in the
 * browser build: the built-in themes' photos and videos ship with the web
 * app (themeBackgroundsBuild.ts) and are read from its own origin.
 */
export async function serveThemeBackground(
  fileName: string,
  rangeHeader: string | null,
  headOnly: boolean,
): Promise<Response> {
  if (!THEME_BACKGROUND_FILE_REGEX.test(fileName)) {
    throw new BackgroundMediaError(400, 'Invalid theme background name')
  }
  const url = themeBackgrounds[fileName]
  if (!url) throw new BackgroundMediaError(404, 'Background media not found')
  return fetchShippedFile(url, rangeHeader, headOnly)
}

import themeBackgrounds from 'virtual:theme-backgrounds'
import { BackgroundMediaError } from '../../../../../../server/src/service/background-media/BackgroundMediaError'
import { THEME_BACKGROUND_FILE_REGEX } from '../../../../../../server/src/service/slide-templates/theme-backgrounds/constants'

/**
 * `service/slide-templates/theme-backgrounds/serveThemeBackground.ts` in the
 * browser build: the built-in themes' photos and videos ship with the web
 * app (themeBackgroundsBuild.ts), read from its own origin, where nginx
 * answers byte ranges (WebKit plays a video only from them) and the
 * browser's HTTP cache keeps each file once a theme showed it.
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
  const response = await fetch(url, {
    method: headOnly ? 'HEAD' : 'GET',
    headers: rangeHeader ? { Range: rangeHeader } : {},
  })
  if (response.status === 404) {
    throw new BackgroundMediaError(404, 'Background media not found')
  }
  // A fetched answer's headers can't change; the route adds its own.
  return new Response(response.body, response)
}

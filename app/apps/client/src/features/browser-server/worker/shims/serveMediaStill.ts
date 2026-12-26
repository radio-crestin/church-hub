/**
 * `service/background-media/stills/serveMediaStill.ts` in the browser build:
 * no FFmpeg here, so the page draws its own small pictures from the files.
 */
import { BackgroundMediaError } from '../../../../../../server/src/service/background-media/BackgroundMediaError'

export async function serveMediaStill(): Promise<never> {
  throw new BackgroundMediaError(404, 'The browser makes its own stills', {
    code: 'still_unavailable',
  })
}

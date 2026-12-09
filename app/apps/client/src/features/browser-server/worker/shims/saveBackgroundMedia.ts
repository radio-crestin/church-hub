/**
 * `service/background-media/saveBackgroundMedia.ts` in the browser build:
 * the browser keeps no files, so a gallery upload goes straight to the
 * church's storage (POST /api/media/backgrounds/uploads).
 */
import { BackgroundMediaError } from '../../../../../../server/src/service/background-media/BackgroundMediaError'

export async function saveBackgroundMedia(): Promise<never> {
  throw new BackgroundMediaError(409, 'Upload to the church storage instead', {
    code: 'cloud_upload_required',
  })
}

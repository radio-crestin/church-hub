import { formatFileSize } from '~/utils/formatFileSize'
import { BackgroundMediaUploadError } from '../service'

/**
 * A failed upload's message key (`errors.<code>`) and the sizes it names,
 * formatted for people: the file limit (`max`), or the church's storage
 * used and total (`used`, `total`).
 */
export function uploadErrorValues(error: unknown, locale: string) {
  if (!(error instanceof BackgroundMediaUploadError)) {
    return { code: 'uploadFailed' as const, values: {} }
  }
  const size = (bytes?: number) =>
    bytes === undefined ? '' : formatFileSize(bytes, locale)
  return {
    code: error.code,
    values: {
      max: size(error.sizes.maxBytes),
      used: size(error.sizes.usedBytes),
      total: size(error.sizes.quotaBytes),
    },
  }
}

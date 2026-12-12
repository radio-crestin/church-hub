import { getApiUrl, isMobile, isTauri } from '~/config'
import { isTunnelOpen } from '~/features/remote-access/tunnel/tunnelState'
import { apiFetch } from '~/utils/apiFetch'
import { getAuthHeaders } from '~/utils/getAuthHeaders'
import { createLogger } from '~/utils/logger'
import { BackgroundMediaUploadError } from './BackgroundMediaUploadError'
import { sendWithProgress } from './sendWithProgress'
import { toUploadError } from './toUploadError'
import type { BackgroundMedia } from './types'
import { getBackgroundMediaMimeType } from '../utils/getBackgroundMediaMimeType'

const logger = createLogger('app:background-media')

/** The answer's JSON, or nothing (a bare 413 from the server's body limit). */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}

/** The PC is reached over plain HTTP here, so the bytes sent can be counted. */
const reachedDirectly = () => !isTunnelOpen() && !(isTauri() && isMobile())

/**
 * Uploads an image or video to the church PC as the raw request body: the
 * PC keeps it (offline too) and puts it in the church's storage itself.
 *
 * Not routed through `fetcher`: its 15 s timeout would abort a large video
 * mid-upload, and the refusal reason has to come from the response status.
 */
export async function uploadToChurchPc(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<BackgroundMedia> {
  const apiUrl = getApiUrl()
  if (!apiUrl) {
    throw new BackgroundMediaUploadError(
      'uploadFailed',
      'API URL is not configured',
    )
  }
  logger.debug(`Uploading ${file.name} (${file.size} bytes) to the church PC`)

  const url = `${apiUrl}/api/media/backgrounds?name=${encodeURIComponent(file.name)}`
  const headers = {
    ...getAuthHeaders(),
    'Content-Type': getBackgroundMediaMimeType(file),
  }
  const { status, text } = reachedDirectly()
    ? await sendWithProgress(
        url,
        { method: 'POST', headers, body: file, withCredentials: true },
        onProgress,
      )
    : await apiFetch(url, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: file,
      }).then(async (response) => ({
        status: response.status,
        text: await response.text(),
      }))

  const result = parseJson(text) as { data?: BackgroundMedia; code?: string }
  if (status < 200 || status >= 300) {
    logger.error(`Upload of ${file.name} failed (${status}): ${text}`)
    throw toUploadError(status, result)
  }
  if (!result.data) {
    throw new BackgroundMediaUploadError(
      'uploadFailed',
      'Upload response has no data',
    )
  }
  return result.data
}

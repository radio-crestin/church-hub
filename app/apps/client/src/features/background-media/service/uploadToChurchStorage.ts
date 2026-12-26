import { getApiUrl, isTauri } from '~/config'
import { apiFetch } from '~/utils/apiFetch'
import { getAuthHeaders } from '~/utils/getAuthHeaders'
import { createLogger } from '~/utils/logger'
import { phoneFetch } from '~/utils/phoneFetch'
import { BackgroundMediaUploadError } from './BackgroundMediaUploadError'
import { sendWithProgress } from './sendWithProgress'
import { toUploadError } from './toUploadError'
import type { BackgroundMedia } from './types'
import { getBackgroundMediaMimeType } from '../utils/getBackgroundMediaMimeType'
import { hashFile } from '../utils/hashFile'

const logger = createLogger('app:background-media')

type UploadAnswer =
  | { media: BackgroundMedia }
  | { upload: { url: string; headers: Record<string, string> } }

/** Asks the app's server for the file: listed, or a presigned upload. */
async function askForUpload(file: {
  hash: string
  size: number
  type: string
  name: string
}): Promise<UploadAnswer> {
  const response = await apiFetch(
    `${getApiUrl()}/api/media/backgrounds/uploads`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(file),
    },
  )
  const body = (await response.json().catch(() => ({}))) as {
    data?: UploadAnswer
    code?: string
  }
  if (!response.ok || !body.data) {
    logger.error(`Upload refused (${response.status}): ${body.code ?? ''}`)
    throw toUploadError(response.status, body)
  }
  return body.data
}

/**
 * The file's bytes into the bucket, whose own rules let only the web app's
 * page in: the phone app sends them with its HTTP client, which can't count
 * what is sent.
 */
async function sendToBucket(
  { url, headers }: { url: string; headers: Record<string, string> },
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<{ status: number }> {
  if (isTauri()) return phoneFetch(url, { method: 'PUT', headers, body: file })
  return sendWithProgress(
    url,
    { method: 'PUT', headers, body: file },
    onProgress,
  )
}

/**
 * Uploads a gallery file straight to the church's storage, without the
 * church PC (the web app or a joined phone with the PC off): the file's
 * sha256 names it, the server answers it listed (the church had it) or with
 * a presigned upload, the bytes go to the bucket from here, and the server
 * lists it. The PC copies it down when it next syncs.
 */
export async function uploadToChurchStorage(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<BackgroundMedia> {
  const described = {
    hash: await hashFile(file),
    size: file.size,
    type: getBackgroundMediaMimeType(file),
    name: file.name,
  }
  logger.debug(
    `Uploading ${file.name} (${file.size} bytes) to the church storage`,
  )
  const first = await askForUpload(described)
  if ('media' in first) return first.media

  const stored = await sendToBucket(first.upload, file, onProgress)
  if (stored.status !== 200) {
    logger.error(`Bucket upload of ${file.name} failed (${stored.status})`)
    throw new BackgroundMediaUploadError(
      'uploadFailed',
      `Bucket upload failed with status ${stored.status}`,
    )
  }
  const listed = await askForUpload(described)
  if ('media' in listed) return listed.media
  throw new BackgroundMediaUploadError(
    'uploadFailed',
    'The upload was not listed',
  )
}

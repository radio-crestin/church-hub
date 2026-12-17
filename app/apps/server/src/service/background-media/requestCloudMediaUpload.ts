import { BackgroundMediaError } from './BackgroundMediaError'
import { BACKGROUND_MEDIA_TYPES } from './constants'
import { sanitizeMediaName } from './sanitizeMediaName'
import { toBackgroundMedia } from './toBackgroundMedia'
import type { BackgroundMedia } from './types'
import { CloudMediaRefused } from '../cloud-media/CloudMediaRefused'
import { putCloudMedia } from '../cloud-media/putCloudMedia'
import { readCloudMediaIndex } from '../cloud-media/readCloudMediaIndex'
import type { CloudMediaPut } from '../cloud-media/types'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

export interface CloudMediaUploadRequest {
  hash: string
  size: number
  type: string
  /** The file's name on the device it came from. */
  name?: string
}

export type CloudMediaUploadAnswer =
  | { media: BackgroundMedia }
  | { upload: Extract<CloudMediaPut, { upload: unknown }>['upload'] }

function parse(body: unknown): CloudMediaUploadRequest {
  const { hash, size, type, name } = (body ?? {}) as Record<string, unknown>
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) {
    throw new BackgroundMediaError(400, 'Invalid hash')
  }
  if (!Number.isSafeInteger(size) || (size as number) <= 0) {
    throw new BackgroundMediaError(400, 'Invalid size')
  }
  if (!BACKGROUND_MEDIA_TYPES.some(({ mimeType }) => mimeType === type)) {
    throw new BackgroundMediaError(
      415,
      `Unsupported media type: ${String(type)}`,
    )
  }
  const originalName = sanitizeMediaName(name)
  return {
    hash,
    size: size as number,
    type: type as string,
    ...(originalName && { name: originalName }),
  }
}

/**
 * A gallery upload straight to the church's storage, for a device without
 * the church PC (the browser's server): the service answers the file
 * listed (the church had it) or a presigned upload the page sends it
 * with, then asks again. Refusals keep the service's status and code
 * (too large, storage full with its numbers, another type); a service
 * from before uploads were kept answers 503 `needs_church_pc`, so a web
 * app deployed first never half-uploads.
 */
export async function requestCloudMediaUpload(
  body: unknown,
): Promise<CloudMediaUploadAnswer> {
  const file = parse(body)
  const identity = await getCloudIdentity()
  if (!identity) {
    throw new BackgroundMediaError(
      409,
      'This church does not sync to the cloud',
    )
  }
  try {
    const answer = await putCloudMedia(identity, file)
    if ('upload' in answer) return answer
    await readCloudMediaIndex(identity.readUrl, { fresh: true })
    const { id, size, createdAt, name } = answer.media
    return {
      media: {
        ...toBackgroundMedia(id, size, (createdAt ?? 0) * 1000),
        ...(name && { name }),
        cloud: 'stored',
      },
    }
  } catch (error) {
    if (!(error instanceof CloudMediaRefused)) throw error
    if (error.code === 'storage_unavailable') {
      throw new BackgroundMediaError(
        503,
        'The church storage takes no uploads yet',
        {
          code: 'needs_church_pc',
        },
      )
    }
    throw new BackgroundMediaError(error.status, `Refused: ${error.code}`, {
      code: error.code,
      ...error.details,
    })
  }
}

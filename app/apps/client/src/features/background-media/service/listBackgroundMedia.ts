import { fetchJsonWithStatus } from '~/utils/fetcher'
import { MediaProblemError, mediaProblemOf } from './MediaProblemError'
import type { BackgroundMedia } from './types'

interface ApiResponse<T> {
  data?: T
  error?: string
}

/**
 * Every uploaded background image and video, newest first. Throws a
 * MediaProblemError saying why there is no list.
 */
export async function listBackgroundMedia(): Promise<BackgroundMedia[]> {
  const { status, body } = await fetchJsonWithStatus<
    ApiResponse<BackgroundMedia[]>
  >('/api/media/backgrounds')
  if (!body.data) {
    throw new MediaProblemError(
      mediaProblemOf(status),
      body.error ?? `HTTP ${status}`,
    )
  }
  return body.data
}

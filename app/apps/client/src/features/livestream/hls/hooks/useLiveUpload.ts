import { useHlsStatus } from './useHlsStatus'
import type { HlsUploadStatus } from '../types'

/** The upload of the livestream that runs now (or ends); null with none. */
export function useLiveUpload(): HlsUploadStatus | null {
  const status = useHlsStatus()
  return status?.state === 'live' || status?.state === 'finishing'
    ? status
    : null
}

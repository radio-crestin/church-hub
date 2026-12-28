import { useTranslation } from 'react-i18next'

import type { HlsUploadStatus } from '../types'

/** How the upload keeps up: in a few words, and in full (`details`). */
export function useUploadHealth(status: HlsUploadStatus) {
  const { t } = useTranslation('livestream')
  const uploaded = t('hls.live.uploaded', { count: status.segmentsUploaded })

  if (status.lastError) {
    return {
      tone: 'error',
      words: t('hls.live.failing'),
      details: t('hls.live.lastError', { error: status.lastError }),
    } as const
  }
  if (status.watchProblem) {
    return {
      tone: 'error',
      words: t('hls.live.noPage'),
      details: uploaded,
    } as const
  }
  if (status.state === 'finishing') {
    return {
      tone: 'busy',
      words: t('hls.live.finishing'),
      details: uploaded,
    } as const
  }
  const words = (() => {
    if (!status.hasVideo) return t('hls.live.eventsOnly')
    return status.segmentsWaiting > 0
      ? t('hls.live.behind', { seconds: Math.round(status.behindSeconds) })
      : t('hls.live.upToDate')
  })()
  return { tone: 'ok', words, details: uploaded } as const
}

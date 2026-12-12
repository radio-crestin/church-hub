import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings'
import { CopyValue } from '../../components/settings-page/CopyValue'
import { useHlsStatus } from '../hooks/useHlsStatus'
import type { HlsUploadStatus } from '../types'

/** One line on how the upload keeps up. */
function useHealthLine(status: HlsUploadStatus): string {
  const { t } = useTranslation('livestream')
  if (status.state === 'finishing') return t('hls.live.finishing')
  if (!status.hasVideo) return t('hls.live.eventsOnly')
  const uploaded = t('hls.live.uploaded', { count: status.segmentsUploaded })
  const lag =
    status.segmentsWaiting > 0
      ? t('hls.live.behind', { seconds: Math.round(status.behindSeconds) })
      : t('hls.live.upToDate')
  return `${uploaded} · ${lag}`
}

/**
 * On the Live Stream page while a stream uploads: its HLS URL to copy and
 * the upload's health (segments up, how far behind, the last error).
 */
export function HlsLivePanel() {
  const status = useHlsStatus()
  if (status?.state !== 'live' && status?.state !== 'finishing') return null
  return <HlsLiveStatus status={status} />
}

function HlsLiveStatus({ status }: { status: HlsUploadStatus }) {
  const { t } = useTranslation('livestream')
  const health = useHealthLine(status)
  const tone = status.lastError
    ? 'error'
    : status.state === 'finishing'
      ? 'busy'
      : 'ok'

  return (
    <div
      data-testid="hls-live-status"
      className="space-y-2 rounded-xl border border-line bg-panel p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-fg">{t('hls.title')}</span>
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-hint tabular-nums">
          <SettingsStatusDot tone={tone} />
          {health}
        </span>
      </div>
      {status.hlsUrl && (
        <CopyValue label={t('hls.hlsLabel')} value={status.hlsUrl} />
      )}
      {status.lastError && (
        <p className="break-words text-xs text-fg-body">
          {t('hls.live.lastError', { error: status.lastError })}
        </p>
      )}
    </div>
  )
}

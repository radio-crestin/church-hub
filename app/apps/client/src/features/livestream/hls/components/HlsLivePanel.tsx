import { useTranslation } from 'react-i18next'

import { WatchAddress } from '~/features/church-videos'
import { SettingsStatusDot } from '~/features/settings'
import { CopyValue } from '../../components/settings-page/CopyValue'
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
 * On the Live Stream page while a stream uploads: the address of its watch
 * page, its HLS URL, and the upload's health (segments up, how far behind,
 * the last error).
 */
export function HlsLivePanel({ status }: { status: HlsUploadStatus }) {
  const { t } = useTranslation(['livestream', 'videos'])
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
        <h2 className="text-base font-semibold text-fg">
          {status.watchUrl ? t('videos:watch.title') : t('hls.title')}
        </h2>
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-hint tabular-nums">
          <SettingsStatusDot tone={tone} />
          {health}
        </span>
      </div>
      {status.watchUrl && (
        <WatchAddress url={status.watchUrl} hint={t('videos:watch.liveHint')} />
      )}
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

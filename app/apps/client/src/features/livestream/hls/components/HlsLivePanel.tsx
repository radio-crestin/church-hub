import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { WatchAddress } from '~/features/church-videos'
import { SettingsStatusDot } from '~/features/settings'
import { usePermissions } from '~/provider/permissions-provider'
import { CopyValue } from '../../components/settings-page/CopyValue'
import { useLiveUpload } from '../hooks/useLiveUpload'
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
export function HlsLivePanel() {
  const status = useLiveUpload()
  return status && <LiveUpload status={status} />
}

function LiveUpload({ status }: { status: HlsUploadStatus }) {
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
      className="space-y-1.5 rounded-xl border border-line bg-panel px-3 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="text-sm font-semibold text-fg">
          {status.watchUrl || status.watchProblem
            ? t('videos:watch.title')
            : t('hls.title')}
        </h2>
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-hint tabular-nums">
          <SettingsStatusDot tone={tone} />
          {health}
        </span>
      </div>
      {status.watchUrl && (
        <WatchAddress url={status.watchUrl} hint={t('videos:watch.liveHint')} />
      )}
      {status.watchProblem === 'lists_files' && <ListedStorageNote />}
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

/** Why the livestream is held off the hub, and where to put it right. */
function ListedStorageNote() {
  const { t } = useTranslation('videos')
  const { hasPermission } = usePermissions()
  return (
    <div className="space-y-2" data-testid="watch-listed-storage">
      <p className="max-w-prose text-sm text-warning">{t('watch.listed')}</p>
      {hasPermission('settings.view') && (
        <Link
          to="/settings/livestream/hls"
          className="inline-flex h-8 items-center rounded-lg bg-field px-3 text-sm font-medium text-fg hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus touch:min-h-11"
        >
          {t('watch.listedLink')}
        </Link>
      )}
    </div>
  )
}

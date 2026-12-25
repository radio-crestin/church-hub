import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { getAppRuntime } from '~/features/app-runtime/service/appRuntime'
import {
  CloudOffNote,
  StorageChoice,
  useChurchVideos,
  WatchAddress,
} from '~/features/church-videos'
import { usePermissions } from '~/provider/permissions-provider'
import { HlsLivePanel } from './HlsLivePanel'
import { useStreamSourceConfig } from '../../hooks'
import { useHlsConfig } from '../hooks/useHlsConfig'
import { useHlsStatus } from '../hooks/useHlsStatus'

/**
 * On the Live Stream page: where people watch the livestream. While it
 * runs, its address and how the upload keeps up; before, what is missing
 * for it to have one (the cloud, storage, the video itself), one step at a
 * time, then the last livestream's.
 */
export function WatchPageCard() {
  const status = useHlsStatus()
  if (status?.state === 'live' || status?.state === 'finishing') {
    return <HlsLivePanel status={status} />
  }
  // The demo has no hub to show its livestream on.
  if (getAppRuntime() === 'demo') return null
  return <WatchPageSetup />
}

function WatchPageSetup() {
  const { t } = useTranslation('videos')
  const { videos, cloudOff, isPending } = useChurchVideos()
  const { config: storage, isLoading } = useHlsConfig()
  const { config: stream } = useStreamSourceConfig()
  if (isPending || isLoading) return null

  const last = videos?.videos[0]
  const content = (): ReactNode => {
    if (cloudOff) return <CloudOffNote />
    // Undefined for who may not read the settings: they see what there is.
    if (storage === null || storage?.isEnabled === false) {
      return <StorageChoice request={videos?.storageRequest ?? null} />
    }
    if (stream?.source === 'obs-direct') return <SourceHint />
    if (last) {
      return (
        <WatchAddress
          url={last.watchUrl}
          title={last.title}
          hint={t('watch.lastHint')}
        />
      )
    }
    return <p className="text-sm text-fg-label">{t('watch.nextHint')}</p>
  }

  return (
    <section
      data-testid="watch-page-card"
      className="space-y-3 rounded-xl border border-line bg-panel p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-fg">{t('watch.title')}</h2>
        {last && (
          <Link
            to="/livestream-videos"
            className="text-sm font-medium text-focus hover:underline"
          >
            {t('watch.allVideos')}
          </Link>
        )}
      </div>
      {content()}
    </section>
  )
}

/** OBS sends its video past Church Hub: the way to send it through. */
function SourceHint() {
  const { t } = useTranslation('videos')
  const { hasPermission } = usePermissions()
  return (
    <div className="space-y-3" data-testid="watch-source">
      <p className="max-w-prose text-sm text-fg-label">{t('watch.source')}</p>
      {hasPermission('settings.view') && (
        <Link
          to="/settings/livestream/source"
          className="inline-flex h-8 items-center rounded-lg bg-field px-3 text-sm font-medium text-fg hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus touch:min-h-11"
        >
          {t('watch.sourceLink')}
        </Link>
      )}
    </div>
  )
}

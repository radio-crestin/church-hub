import { Link } from '@tanstack/react-router'
import { Globe } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useChurchVideos } from '~/features/church-videos'
import { RowSettingsLink } from './RowSettingsLink'
import { StorageActions } from './StorageActions'
import { storageRequestText } from './storageRequestText'
import { WatchPageLink } from './WatchPageLink'
import { LinkFieldPlaceholder } from '../../components/stream-panel/LinkFieldPlaceholder'
import { StreamPanelRow } from '../../components/stream-panel/StreamPanelRow'
import { useStreamSourceConfig } from '../../hooks'
import { useHlsConfig } from '../hooks/useHlsConfig'

/**
 * Between livestreams: what is missing for the next one to have a watch page
 * (the cloud, storage, the video itself), one step at a time, then the last
 * one's address.
 */
export function NextWatchPageRow() {
  const { t, i18n } = useTranslation('videos')
  const { videos, cloudOff, isPending } = useChurchVideos()
  const { config: storage, isLoading } = useHlsConfig()
  const { config: stream } = useStreamSourceConfig()
  const row = (words: ReactNode, aside?: ReactNode, testId?: string) => (
    <StreamPanelRow
      icon={Globe}
      name={t('watch.title')}
      testId={testId ?? 'watch-page-row'}
      aside={aside}
    >
      {words}
    </StreamPanelRow>
  )

  if (isPending || isLoading) {
    return row(
      t('loading'),
      <LinkFieldPlaceholder isComing>{t('loading')}</LinkFieldPlaceholder>,
      'watch-page-loading',
    )
  }
  if (cloudOff) {
    return row(
      <span data-testid="videos-cloud-off">{t('watch.cloudNeeded')}</span>,
      <RowSettingsLink to="/settings/cloud">
        {t('watch.cloudLink')}
      </RowSettingsLink>,
    )
  }
  // Undefined for who may not read the settings: they see what there is.
  if (storage === null || storage?.isEnabled === false) {
    const request = videos?.storageRequest ?? null
    return row(
      request ? (
        <span role="status" data-testid="storage-request-sent">
          {storageRequestText(request, t, i18n.language)}
        </span>
      ) : (
        t('watch.storage')
      ),
      <StorageActions canRequest={!request} />,
    )
  }
  if (stream?.source === 'obs-direct') {
    return row(
      <span data-testid="watch-source">{t('watch.source')}</span>,
      <RowSettingsLink to="/settings/livestream/source">
        {t('watch.sourceLink')}
      </RowSettingsLink>,
    )
  }
  const last = videos?.videos[0]
  if (!last) return row(t('watch.nextHint'))
  return row(
    <>
      {t('watch.lastHint')}
      {' · '}
      <Link
        to="/livestream-videos"
        className="whitespace-nowrap font-medium text-focus hover:underline"
      >
        {t('watch.allVideos')}
      </Link>
    </>,
    <WatchPageLink url={last.watchUrl} title={last.title} />,
  )
}

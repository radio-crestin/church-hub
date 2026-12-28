import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { getAppRuntime } from '~/features/app-runtime/service/appRuntime'
import { useChurchVideos } from '~/features/church-videos'
import { CopyHlsLink } from './CopyHlsLink'
import { PlayerStep } from './PlayerStep'
import { StepLink } from './StepLink'
import { StorageActions } from './StorageActions'
import { storageRequestText } from './storageRequestText'
import { WatchPageActions } from './WatchPageActions'
import { InlineDot } from '../../components/stream-panel/InlineDot'
import { LinkField } from '../../components/stream-panel/LinkField'
import {
  type PlayerProps,
  PlayerView,
} from '../../components/stream-panel/PlayerView'
import { ShareMessage } from '../../components/stream-panel/ShareMessage'
import { useStreamSourceConfig } from '../../hooks'
import { useHlsConfig } from '../hooks/useHlsConfig'

/**
 * Between livestreams: what is missing for the next one to have a watch page
 * (the cloud, storage, the video itself), one step at a time, then the last
 * one's address, or the message that waits for the first one's.
 */
export function NextHlsPlayer(props: PlayerProps) {
  const { t, i18n } = useTranslation(['videos', 'livestream'])
  const { videos, cloudOff, isPending } = useChurchVideos()
  const { config: storage, isLoading } = useHlsConfig()
  const { config: stream } = useStreamSourceConfig()
  const last = videos?.videos[0]
  const isLoadingAny = isPending || isLoading

  const step = (words: ReactNode, actions?: ReactNode) => (
    <PlayerStep actions={actions}>{words}</PlayerStep>
  )
  const waiting = (words: string) => (
    <ShareMessage url={null} noLink={{ words, isComing: true }} />
  )

  const content = () => {
    // The demo has no hub to show its livestream on.
    if (getAppRuntime() === 'demo') return step(t('watch.cloudNeeded'))
    if (isLoadingAny) return waiting(t('loading'))
    if (cloudOff) {
      return step(
        <span data-testid="videos-cloud-off">{t('watch.cloud')}</span>,
        <StepLink to="/settings/cloud">{t('watch.cloudLink')}</StepLink>,
      )
    }
    // Undefined for who may not read the settings: they see what there is.
    if (storage === null || storage?.isEnabled === false) {
      const request = videos?.storageRequest ?? null
      return step(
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
      return step(
        <span data-testid="watch-source">{t('watch.source')}</span>,
        <StepLink to="/settings/livestream/source">
          {t('watch.sourceLink')}
        </StepLink>,
      )
    }
    if (!last) return waiting(t('livestream:broadcast.linkAfterStart'))
    return step(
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
      <LinkField
        url={last.watchUrl}
        copyLabel={t('copyLink')}
        testId="watch-url"
      />,
    )
  }

  return (
    <PlayerView
      {...props}
      testId={isLoadingAny ? 'hls-player-loading' : 'hls-player'}
      status={
        <>
          <InlineDot tone="busy" />
          {t('livestream:broadcast.youtube.idle')}
        </>
      }
      actions={
        <>
          <WatchPageActions url={last?.watchUrl ?? null} title={last?.title} />
          <CopyHlsLink url={null} />
        </>
      }
    >
      {content()}
    </PlayerView>
  )
}

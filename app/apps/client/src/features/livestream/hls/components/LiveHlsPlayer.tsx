import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyHlsLink } from './CopyHlsLink'
import { PlayerStep } from './PlayerStep'
import { SourceStep } from './SourceStep'
import { StepLink } from './StepLink'
import { WatchPageActions } from './WatchPageActions'
import { InlineDot } from '../../components/stream-panel/InlineDot'
import { LinkField } from '../../components/stream-panel/LinkField'
import {
  type PlayerProps,
  PlayerView,
} from '../../components/stream-panel/PlayerView'
import { ProblemOverlay } from '../../components/stream-panel/ProblemOverlay'
import { ShareMessage } from '../../components/stream-panel/ShareMessage'
import { useStreamSourceConfig } from '../../hooks'
import { useUploadHealth } from '../hooks/useUploadHealth'
import type { HlsUploadStatus } from '../types'

/**
 * While a stream uploads: how the upload keeps up, and the message with its
 * watch page's link, or its HLS link where it has no page.
 */
export function LiveHlsPlayer({
  upload,
  problem,
  ...props
}: PlayerProps & { upload: HlsUploadStatus }) {
  const { t } = useTranslation(['livestream', 'videos'])
  const [showsError, setShowsError] = useState(false)
  const { tone, words, details } = useUploadHealth(upload)
  const { config: source } = useStreamSourceConfig()
  const { watchUrl, watchProblem, hlsUrl, lastError } = upload

  const content = () => {
    if (watchUrl) {
      return (
        <ShareMessage url={watchUrl} noLink={{ words: '', isComing: false }} />
      )
    }
    if (watchProblem === 'lists_files') {
      return (
        <PlayerStep
          actions={
            <StepLink to="/settings/livestream/hls">
              {t('videos:watch.listedLink')}
            </StepLink>
          }
        >
          <span data-testid="watch-listed-storage" className="text-warning">
            {t('videos:watch.listed')}
          </span>
        </PlayerStep>
      )
    }
    if (!hlsUrl) {
      return source?.source === 'obs-direct' ? (
        <SourceStep />
      ) : (
        <ShareMessage
          url={null}
          noLink={{ words: t('broadcast.linkComing'), isComing: true }}
        />
      )
    }
    return (
      <PlayerStep
        actions={
          <LinkField
            url={hlsUrl}
            copyLabel={t('hls.live.copyLink')}
            testId="hls-url"
          />
        }
      >
        {t('player.onlyHls')}
      </PlayerStep>
    )
  }

  return (
    <PlayerView
      {...props}
      testId="hls-live-status"
      tooltip={details}
      status={
        <>
          <InlineDot tone={tone} />
          {words}
          {lastError && (
            <>
              {' '}
              <button
                type="button"
                data-testid="hls-error-details"
                onClick={() => setShowsError(true)}
                className="cursor-pointer rounded font-medium text-focus hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {t('hls.live.details')}
              </button>
            </>
          )}
        </>
      }
      actions={
        <>
          <WatchPageActions url={watchUrl} />
          <CopyHlsLink url={hlsUrl} />
        </>
      }
      problem={
        <>
          {lastError && showsError && (
            <ProblemOverlay
              testId="hls-error"
              onClose={() => setShowsError(false)}
            >
              {t('hls.live.lastError', { error: lastError })}
            </ProblemOverlay>
          )}
          {problem}
        </>
      }
    >
      {content()}
    </PlayerView>
  )
}

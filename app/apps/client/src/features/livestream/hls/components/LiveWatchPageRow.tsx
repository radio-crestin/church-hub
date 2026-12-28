import { Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyHlsLink } from './CopyHlsLink'
import { RowSettingsLink } from './RowSettingsLink'
import { WatchPageLink } from './WatchPageLink'
import { InlineDot } from '../../components/stream-panel/InlineDot'
import { LinkField } from '../../components/stream-panel/LinkField'
import { StreamPanelRow } from '../../components/stream-panel/StreamPanelRow'
import { useUploadHealth } from '../hooks/useUploadHealth'
import type { HlsUploadStatus } from '../types'

/**
 * While a stream uploads: how the upload keeps up, the address of its watch
 * page and its HLS link, which takes the address's place where there is none.
 */
export function LiveWatchPageRow({ status }: { status: HlsUploadStatus }) {
  const { t } = useTranslation(['livestream', 'videos'])
  const { tone, words, details } = useUploadHealth(status)
  const { watchUrl, watchProblem, hlsUrl } = status

  const link = () => {
    if (watchUrl) return <WatchPageLink url={watchUrl} />
    if (watchProblem === 'lists_files') {
      return (
        <RowSettingsLink to="/settings/livestream/hls">
          {t('videos:watch.listedLink')}
        </RowSettingsLink>
      )
    }
    return (
      hlsUrl && (
        <LinkField
          url={hlsUrl}
          onCopy={() => navigator.clipboard.writeText(hlsUrl)}
          copyLabel={t('hls.live.copyLink')}
          testId="hls-url"
        />
      )
    )
  }

  return (
    <StreamPanelRow
      icon={Globe}
      name={
        watchUrl || watchProblem ? t('videos:watch.title') : t('hls.hlsLabel')
      }
      tooltip={watchProblem ? undefined : details}
      isProblem={tone === 'error' || !!watchProblem}
      testId="hls-live-status"
      aside={link()}
    >
      {/* First: longer words never push it out of reach. */}
      {hlsUrl && (watchUrl || watchProblem) && (
        <>
          <CopyHlsLink url={hlsUrl} />
          {' · '}
        </>
      )}
      {watchProblem === 'lists_files' ? (
        <span data-testid="watch-listed-storage" className="text-warning">
          {t('videos:watch.listed')}
        </span>
      ) : (
        <>
          <InlineDot tone={tone} />
          {words}
        </>
      )}
    </StreamPanelRow>
  )
}

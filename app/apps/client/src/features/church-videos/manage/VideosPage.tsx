import { Link } from '@tanstack/react-router'
import { Video } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState, PageHeader } from '~/ui/page'
import { CloudOffNote } from './CloudOffNote'
import { ManagedVideo } from './ManagedVideo'
import { SecretPageCard } from './SecretPageCard'
import { OlderVideosButton } from '../components/OlderVideosButton'
import { VIDEO_GRID } from '../components/videoGrid'
import { useChurchVideos } from '../hooks/useChurchVideos'
import { videoErrorText } from '../utils/videoErrorText'

/** The church's livestreams on the hub, and the secret page that shows them all. */
export function VideosPage() {
  const { t } = useTranslation('videos')
  const { videos, older, isPending, cloudOff, error } = useChurchVideos()

  return (
    <div
      className="flex h-full flex-col gap-4 lg:overflow-hidden"
      data-testid="videos-page"
    >
      <PageHeader title={t('title')} />
      <div className="flex flex-1 flex-col gap-5 lg:overflow-auto">
        {isPending && (
          <p role="status" className="text-sm text-fg-hint">
            {t('loading')}
          </p>
        )}
        {cloudOff && <CloudOffNote />}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {t('list.loadFailed', { error: videoErrorText(error, t) })}
          </p>
        )}
        {videos && <SecretPageCard page={videos.page} />}
        {videos && videos.videos.length > 0 && (
          <ul className={`${VIDEO_GRID} pb-4`}>
            {videos.videos.map((video) => (
              <li key={video.id}>
                <ManagedVideo video={video} />
              </li>
            ))}
          </ul>
        )}
        {older && (
          <OlderVideosButton
            onClick={older.show}
            isLoading={older.isLoading}
            hasFailed={older.hasFailed}
          />
        )}
        {videos?.videos.length === 0 && (
          <EmptyState
            icon={Video}
            title={t('list.empty')}
            hint={t('list.emptyHint')}
            action={
              <Link
                to="/livestream"
                className="mt-1 text-sm font-medium text-focus hover:underline"
              >
                {t('list.setUp')}
              </Link>
            }
          />
        )}
      </div>
    </div>
  )
}

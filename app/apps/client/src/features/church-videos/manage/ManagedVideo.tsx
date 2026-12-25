import { Code, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { openExternalUrl } from '~/features/livestream/utils'
import { ActionMenu } from '~/ui/menu'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { CopyButton } from '../components/CopyButton'
import { EmbedDialog } from '../components/EmbedDialog'
import { VideoThumb } from '../components/VideoThumb'
import { VideoWhen } from '../components/VideoWhen'
import { useChurchVideoActions } from '../hooks/useChurchVideos'
import type { ChurchVideo } from '../service/churchVideosApi'
import { videoErrorText } from '../utils/videoErrorText'

/** One of the church's videos: open it, copy its link, embed it, remove it. */
export function ManagedVideo({ video }: { video: ChurchVideo }) {
  const { t } = useTranslation('videos')
  const { showToast } = useToast()
  const { remove } = useChurchVideoActions()
  const [asks, setAsks] = useState<'embed' | 'remove' | null>(null)
  const { title } = video

  const removeIt = () => {
    setAsks(null)
    remove.mutate(video.id, {
      onError: (error) =>
        showToast(
          t('list.removeFailed', { error: videoErrorText(error, t) }),
          'error',
        ),
    })
  }

  return (
    <article data-testid={`video-${video.id}`}>
      <button
        type="button"
        onClick={() => void openExternalUrl(video.watchUrl)}
        aria-label={t('list.openVideo', { title })}
        className="block w-full rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <VideoThumb video={video} />
      </button>
      <h3 className="mt-2.5 line-clamp-2 break-words text-sm font-medium text-fg">
        {title}
      </h3>
      <div className="mt-1 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs text-fg-hint">
          <VideoWhen video={video} />
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <CopyButton
            value={video.watchUrl}
            variant="secondary"
            testId="video-copy"
          >
            {t('copyLink')}
          </CopyButton>
          <ActionMenu
            label={t('list.more', { title })}
            testId="video-more"
            size="compact"
            items={[
              {
                id: 'embed',
                label: t('embed.button'),
                icon: <Code size={16} strokeWidth={1.5} />,
                onSelect: () => setAsks('embed'),
                testId: 'video-embed',
              },
              {
                id: 'remove',
                label: t('list.remove'),
                description: t('list.removeHint'),
                icon: <Trash2 size={16} strokeWidth={1.5} />,
                onSelect: () => setAsks('remove'),
                testId: 'video-remove',
              },
            ]}
          />
        </div>
      </div>
      {asks === 'embed' && (
        <EmbedDialog
          title={title}
          embedUrl={video.embedUrl}
          onClose={() => setAsks(null)}
        />
      )}
      <ConfirmModal
        isOpen={asks === 'remove'}
        title={t('list.removeConfirm.title', { title })}
        message={t('list.removeConfirm.message')}
        confirmLabel={t('list.removeConfirm.confirm')}
        variant="danger"
        onConfirm={removeIt}
        onCancel={() => setAsks(null)}
        testId="video-remove-confirm"
      />
    </article>
  )
}

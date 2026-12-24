import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FileMusic,
  Loader2,
  MonitorPlay,
  Square,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ScreenThumbnail } from '~/features/presentation/components/ScreenThumbnail'
import { useCanPresent } from '~/features/presentation/hooks/useCanPresent'
import { useNavigateTemporary } from '~/features/presentation/hooks/usePresentationControls'
import { usePresentationState } from '~/features/presentation/hooks/usePresentationState'
import { usePreviewScreen } from '~/features/presentation/hooks/usePreviewScreen'
import { Button } from '~/ui/button'
import { useSongShow } from '../hooks/useSongShow'

interface SongShowDeckProps {
  /** The player's track plays a song. */
  hasSong: boolean
  /** The phone's live bar already shows the slide, with its own controls. */
  withSlide: boolean
}

/**
 * The player's song on the screens: one button shows it, its slides following
 * the music. A slide changed by hand stays until "Follow the music again".
 */
export function SongShowDeck({ hasSong, withSlide }: SongShowDeckProps) {
  const { t } = useTranslation('music')
  const canPresent = useCanPresent()
  const { state, show, stop } = useSongShow()
  const navigate = useNavigateTemporary()
  const { data: presentation } = usePresentationState()
  const { previewScreen } = usePreviewScreen()

  if (!canPresent || !state || (!state.showing && !hasSong)) return null

  if (!state.showing) {
    return (
      <Button
        onClick={() => show.mutate()}
        disabled={show.isPending}
        className="w-full"
        data-testid="song-show-start"
      >
        {show.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
        ) : (
          <MonitorPlay className="h-4 w-4" strokeWidth={1.5} />
        )}
        {t('songs.show')}
      </Button>
    )
  }

  const { song, slideIndex, slideCount, byHand } = state
  const isLive = !!presentation?.temporaryContent && !presentation.isHidden

  return (
    <div className="space-y-2.5" data-testid="song-show">
      {song ? (
        <>
          <div className="flex items-center gap-2 px-0.5 text-sm">
            <FileMusic
              className="h-4 w-4 shrink-0 text-fg-label"
              strokeWidth={1.5}
            />
            <span
              className="min-w-0 flex-1 truncate text-fg-body"
              data-testid="song-show-title"
            >
              {song.title}
            </span>
            <span
              className="shrink-0 text-xs tabular-nums text-fg-hint"
              data-testid="song-show-position"
            >
              {slideIndex + 1} / {slideCount}
            </span>
          </div>
          {withSlide && (
            <>
              {previewScreen && (
                <div
                  data-testid="song-show-slide"
                  data-live={isLive || undefined}
                  className={`rounded-lg ${isLive ? 'ring-2 ring-live' : 'ring-1 ring-line'}`}
                >
                  <ScreenThumbnail screenId={previewScreen.id} />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  onClick={() => navigate.mutate({ direction: 'prev' })}
                  disabled={slideIndex === 0}
                  data-testid="song-show-previous"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
                  {t('songs.previous')}
                </Button>
                <Button
                  onClick={() => navigate.mutate({ direction: 'next' })}
                  disabled={slideIndex >= slideCount - 1}
                  data-testid="song-show-next"
                >
                  {t('songs.next')}
                  <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
                </Button>
              </div>
            </>
          )}
        </>
      ) : (
        <p className="px-0.5 text-sm text-fg-hint" data-testid="song-show-none">
          {t('songs.noSong')}
        </p>
      )}
      {byHand && (
        <Button
          variant="secondary"
          onClick={() => show.mutate()}
          disabled={show.isPending}
          className="w-full"
          data-testid="song-show-follow"
        >
          <Clock className="h-4 w-4" strokeWidth={1.5} />
          {t('songs.followAgain')}
        </Button>
      )}
      <Button
        variant="secondary"
        onClick={() => stop.mutate()}
        disabled={stop.isPending}
        className="w-full"
        data-testid="song-show-stop"
      >
        <Square className="h-4 w-4" strokeWidth={1.5} />
        {t('songs.stop')}
      </Button>
    </div>
  )
}

import { putOnScreens } from './putOnScreens'
import {
  clearTemporaryContent,
  getPresentationState,
  presentTemporarySong,
  updatePresentationState,
} from '../presentation/presentation-state'
import type { TemporarySongContent } from '../presentation/types'

/** The song on the screens, when it is this one and no presentation's. */
export function songOnScreens(songId: number): TemporarySongContent | null {
  const content = getPresentationState().temporaryContent
  if (content?.type !== 'song' || content.data.songId !== songId) return null
  return content.data.scheduleId === undefined ? content.data : null
}

/**
 * Puts a song's slide up. The one after another song's, while the operator
 * hides the screens, waits hidden too.
 */
export function showSong(
  songId: number,
  slideIndex: number,
  presenterUserId: number | undefined,
  { keepHidden }: { keepHidden: boolean },
): void {
  const { isHidden, temporaryContent } = getPresentationState()
  const presented = presentTemporarySong({
    songId,
    slideIndex,
    presenterUserId,
  })
  putOnScreens(
    keepHidden && isHidden && temporaryContent
      ? updatePresentationState({ isHidden: true })
      : presented,
  )
}

/** Moves the song on the screens to a slide, hidden or not. */
export function moveSong(song: TemporarySongContent, slideIndex: number): void {
  putOnScreens(
    updatePresentationState({
      temporaryContent: {
        type: 'song',
        data: { ...song, currentSlideIndex: slideIndex },
      },
    }),
  )
}

export function clearScreens(): void {
  putOnScreens(clearTemporaryContent())
}

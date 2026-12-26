import {
  clearTemporaryContent,
  getPresentationState,
  presentTemporarySong,
  updatePresentationState,
} from '../presentation/presentation-state'
import { putOnScreens } from '../presentation/putOnScreens'
import type { TemporarySongContent } from '../presentation/types'

/** The song on the screens, when it is this one and no presentation's. */
export function songOnScreens(songId: number): TemporarySongContent | null {
  const content = getPresentationState().temporaryContent
  if (content?.type !== 'song' || content.data.songId !== songId) return null
  return content.data.scheduleId === undefined ? content.data : null
}

/** Puts a song's slide up, or where it waits hidden. */
export function showSong(
  songId: number,
  slideIndex: number,
  presenterUserId: number | undefined,
  { hidden }: { hidden: boolean },
): void {
  const presented = presentTemporarySong({
    songId,
    slideIndex,
    presenterUserId,
  })
  putOnScreens(hidden ? updatePresentationState({ isHidden: true }) : presented)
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

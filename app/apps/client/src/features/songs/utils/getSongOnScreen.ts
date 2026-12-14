import type {
  PresentationState,
  TemporarySongContent,
} from '~/features/presentation/types'

/** The song on the projector, if one is showing (not hidden). */
export function getSongOnScreen(
  state: PresentationState | undefined,
): TemporarySongContent | null {
  const content = state?.temporaryContent
  if (state?.isHidden || content?.type !== 'song') return null
  return content.data
}

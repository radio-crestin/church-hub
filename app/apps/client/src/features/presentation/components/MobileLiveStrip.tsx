import { PhoneLiveBar } from './PhoneLiveBar'
import {
  type LiveProgramSteps,
  useCanPresent,
  useClearSlide,
  useMoveLive,
  usePresentationState,
} from '../hooks'

interface MobileLiveStripProps {
  /**
   * The program whose step is on the screens, if any: next and previous walk
   * it, as the arrow keys do.
   */
  liveProgram: LiveProgramSteps | null
}

/**
 * What is on the screens, above the phone's tab bar on every page without a
 * bar of its own: the shared live row, with its small picture and kind, and
 * hide, previous and next, so the operator never has to leave the page they
 * are on. Who may not present sees the picture and the icon only.
 */
export function MobileLiveStrip({ liveProgram }: MobileLiveStripProps) {
  const { data: state } = usePresentationState()
  const { goNext, goPrev, isMoving } = useMoveLive(liveProgram)
  const clearSlide = useClearSlide()
  const canPresent = useCanPresent()

  if (!state?.temporaryContent || state.isHidden) return null

  return (
    <PhoneLiveBar
      containerTestId="mobile-live-strip"
      testId="mobile-live-strip"
      showsThumbnail
      controls={
        canPresent
          ? {
              prev: { go: goPrev, can: true, busy: isMoving },
              next: { go: goNext, can: true, busy: isMoving },
              visibility: {
                hide: {
                  onClick: () => clearSlide.mutate(),
                  can: true,
                  busy: clearSlide.isPending,
                },
              },
            }
          : undefined
      }
    />
  )
}

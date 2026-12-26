import { PhoneLiveBar } from './PhoneLiveBar'
import {
  type LiveProgramSteps,
  useCanPresent,
  useClearSlide,
  useMoveLive,
} from '../hooks'

interface MobileLiveStripProps {
  /**
   * The program whose step is on the screens, if any: next and previous walk
   * it, as the arrow keys do.
   */
  liveProgram: LiveProgramSteps | null
}

/**
 * What the screens show, above the phone's tab bar on every page without a
 * bar of its own, while they show something: the shared live row, with the screen and what
 * is live, and hide, previous and next, so the operator never has to leave
 * the page they are on. Who may not present sees the screen and the icon
 * only.
 */
export function MobileLiveStrip({ liveProgram }: MobileLiveStripProps) {
  const { goNext, goPrev, isMoving } = useMoveLive(liveProgram)
  const clearSlide = useClearSlide()
  const canPresent = useCanPresent()

  return (
    <PhoneLiveBar
      containerTestId="mobile-live-strip"
      testId="mobile-live-strip"
      controls={
        canPresent
          ? {
              prev: { go: goPrev, can: true, busy: isMoving },
              next: { go: goNext, can: true, busy: isMoving },
              visibility: {
                hide: {
                  onClick: () => clearSlide.mutate(),
                  busy: clearSlide.isPending,
                },
              },
            }
          : undefined
      }
    />
  )
}

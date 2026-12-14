import { PhoneBottomBar } from '~/ui/layout/phone-bottom-bar'
import { PhoneLiveBar } from './PhoneLiveBar'
import { useCanPresent } from '../hooks/useCanPresent'
import { useMoveWhatIsLive } from '../hooks/useMoveWhatIsLive'

/** The middle button's other job, in place of hiding what is live. */
interface PhoneSlideAction {
  onClick: () => void
  isPending: boolean
}

interface PhoneSlideControlsProps {
  /** Prefix of the bar's test ids (`<testId>-prev`, `<testId>-next`, …). */
  testId: string
  onPrev: () => void
  onNext: () => void
  canPrev: boolean
  canNext: boolean
  isNavigating: boolean
  /** What this page shows is on the screens: the middle button hides it. */
  isLive: boolean
  onHide: () => void
  isHiding: boolean
  /** A staged slide (the song's Preview mode) waits: the middle button shows it. */
  project?: PhoneSlideAction
  /** The page is one the tab bar leads to: the tab bar stays under the bar. */
  keepsTabBar?: boolean
  /**
   * A small picture of what is on the screens first, opening the control
   * room: for a page that shows no preview of its own.
   */
  showsLive?: boolean
  /**
   * What is live is not the page's own: previous and next move it, as the
   * control room's do, in place of `onPrev` / `onNext`.
   */
  movesLive?: boolean
}

/**
 * A page's own previous, hide (or show what waits) and next at the bottom of
 * a phone screen, in the shared live row (PhoneLiveBar), after a small
 * picture of what is live when the page asks for it. None for who may not
 * present: the live strip shows what is up for them.
 */
export function PhoneSlideControls({
  testId,
  onPrev,
  onNext,
  canPrev,
  canNext,
  isNavigating,
  isLive,
  onHide,
  isHiding,
  project,
  keepsTabBar = false,
  showsLive = false,
  movesLive = false,
}: PhoneSlideControlsProps) {
  const canPresent = useCanPresent()
  const live = useMoveWhatIsLive()
  if (!canPresent) return null

  return (
    <PhoneBottomBar keepsTabBar={keepsTabBar}>
      <PhoneLiveBar
        containerTestId={`${testId}-controls`}
        testId={testId}
        showsThumbnail={showsLive}
        controls={{
          prev: movesLive
            ? { go: live.goPrev, can: true, busy: live.isMoving }
            : { go: onPrev, can: canPrev, busy: isNavigating },
          next: movesLive
            ? { go: live.goNext, can: true, busy: live.isMoving }
            : { go: onNext, can: canNext, busy: isNavigating },
          middle: {
            hide: { onClick: onHide, can: isLive, busy: isHiding },
            project,
          },
        }}
      />
    </PhoneBottomBar>
  )
}

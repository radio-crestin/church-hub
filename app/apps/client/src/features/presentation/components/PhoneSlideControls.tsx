import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Loader2,
  MonitorUp,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PhoneBottomBar } from '~/ui/layout/phone-bottom-bar'
import { LiveThumbnailButton } from './LiveThumbnailButton'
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
 * Previous, hide (or show the staged slide) and next, as large buttons at the
 * bottom of a phone screen where the thumb reaches them, after a small picture
 * of what is live when the page asks for it. Beside that picture, on a narrow
 * phone, previous and next keep only their arrows. None for who may not
 * present: the live strip names what is up for them.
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
  const { t } = useTranslation(['bible', 'songs'])
  const canPresent = useCanPresent()
  const live = useMoveWhatIsLive()
  if (!canPresent) return null
  const prev = movesLive
    ? { go: live.goPrev, can: true, busy: live.isMoving }
    : { go: onPrev, can: canPrev, busy: isNavigating }
  const next = movesLive
    ? { go: live.goNext, can: true, busy: live.isMoving }
    : { go: onNext, can: canNext, busy: isNavigating }
  const buttonClass =
    'flex h-12 items-center justify-center gap-1.5 rounded-lg text-base font-medium transition-colors disabled:opacity-40'
  const iconButtonClass = `${buttonClass} w-14 shrink-0 bg-field`
  const labelClass = showsLive ? 'max-[389px]:sr-only' : ''

  const middle = project ? (
    <button
      type="button"
      onClick={project.onClick}
      disabled={project.isPending}
      data-testid={`${testId}-project`}
      className={`${buttonClass} flex-1 bg-primary text-white active:bg-indigo-700`}
    >
      {project.isPending ? (
        <Loader2 size={20} strokeWidth={1.5} className="animate-spin" />
      ) : (
        <MonitorUp size={20} strokeWidth={1.5} />
      )}
      {t('songs:preview.project')}
    </button>
  ) : (
    <button
      type="button"
      onClick={onHide}
      disabled={!isLive || isHiding}
      aria-label={t('controls.hide')}
      data-testid={`${testId}-hide`}
      className={`${iconButtonClass} text-fg active:bg-hover`}
    >
      {isHiding ? (
        <Loader2 size={20} strokeWidth={1.5} className="animate-spin" />
      ) : (
        <EyeOff size={20} strokeWidth={1.5} />
      )}
    </button>
  )

  return (
    <PhoneBottomBar keepsTabBar={keepsTabBar}>
      <div
        data-testid={`${testId}-controls`}
        className="flex gap-2 px-3 py-2 bg-panel border-t border-line"
      >
        {showsLive && <LiveThumbnailButton testId={testId} />}
        <button
          type="button"
          onClick={() => !prev.busy && prev.go()}
          disabled={!prev.can || isHiding}
          data-testid={`${testId}-prev`}
          className={`${buttonClass} flex-1 bg-field text-fg active:bg-hover`}
        >
          <ChevronLeft size={20} strokeWidth={1.5} />
          <span className={labelClass}>{t('controls.prev')}</span>
        </button>
        {middle}
        <button
          type="button"
          onClick={() => !next.busy && next.go()}
          disabled={!next.can || isHiding}
          data-testid={`${testId}-next`}
          className={`${buttonClass} flex-1 bg-primary text-white active:bg-indigo-700`}
        >
          <span className={labelClass}>{t('controls.next')}</span>
          <ChevronRight size={20} strokeWidth={1.5} />
        </button>
      </div>
    </PhoneBottomBar>
  )
}

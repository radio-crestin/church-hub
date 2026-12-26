import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  MonitorUp,
  Square,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ContentTypeButton } from './ContentTypeButton'
import { LiveThumbnailButton } from './LiveThumbnailButton'
import { usePresentationState } from '../hooks/usePresentationState'
import { hasScreenContent } from '../utils/hasScreenContent'

/** One step button: what it does, whether it may, and whether it is busy. */
export interface PhoneLiveStep {
  go: () => void
  can: boolean
  busy: boolean
}

/** The button before previous: hide what is live, or show what waits (`project`). */
export interface PhoneLiveVisibility {
  hide: { onClick: () => void; busy: boolean }
  project?: { onClick: () => void; isPending: boolean }
}

interface PhoneLiveBarProps {
  /** The bar's own test id; its buttons are `<testId>-prev`, `-next`, … */
  containerTestId: string
  testId: string
  /** Hide, previous and next; none for who may not present. */
  controls?: {
    prev: PhoneLiveStep
    next: PhoneLiveStep
    visibility: PhoneLiveVisibility
  }
}

const TARGET =
  'flex h-14 shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
const SECONDARY = `${TARGET} bg-field text-fg active:bg-hover`
const PRIMARY = `${TARGET} bg-primary text-white active:bg-primary/90`

/**
 * What the screens show, at the bottom of every phone page. With nothing on
 * them it is gone, or, while a slide waits to be shown, its Show alone. Else
 * one row of equal height: the screen (a tap opens the control room), the live
 * content's icon (a tap opens it, its name spoken and shown as a tooltip),
 * then Stop, previous and next at the right, under the thumb. The screen's
 * size and place never change, whatever is beside it, on every page: its
 * own controls or the live strip.
 */
export function PhoneLiveBar({
  containerTestId,
  testId,
  controls,
}: PhoneLiveBarProps) {
  const { t } = useTranslation(['bible', 'songs'])
  const { data: state } = usePresentationState()
  const isLive = !!state && !state.isHidden && hasScreenContent(state)
  const waits = !!controls?.visibility.project
  if (!isLive && !waits) return null

  const content = isLive ? state.temporaryContent : null
  // A waiting slide's Show takes the row's free room, and previous and next
  // narrow to leave its word room on a 390 px phone.
  const step = waits ? 'w-12' : 'w-14 min-w-0 shrink'

  return (
    <div
      data-testid={containerTestId}
      className="flex items-center gap-2 px-3 py-1 bg-panel border-t border-line"
    >
      {isLive && <LiveThumbnailButton testId={testId} />}
      {content && (
        <ContentTypeButton
          temporaryContent={content}
          iconOnly
          testId={`${testId}-content`}
        />
      )}
      {controls && (
        <VisibilityButton testId={testId} visibility={controls.visibility} />
      )}
      {controls && isLive && (
        <>
          <button
            type="button"
            onClick={() => !controls.prev.busy && controls.prev.go()}
            disabled={!controls.prev.can || controls.visibility.hide.busy}
            aria-label={t('controls.prev')}
            data-testid={`${testId}-prev`}
            className={`${SECONDARY} ${step}`}
          >
            <ChevronLeft size={26} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => !controls.next.busy && controls.next.go()}
            disabled={!controls.next.can || controls.visibility.hide.busy}
            aria-label={t('controls.next')}
            data-testid={`${testId}-next`}
            className={`${PRIMARY} ${step}`}
          >
            <ChevronRight size={28} strokeWidth={2} />
          </button>
        </>
      )}
    </div>
  )
}

function VisibilityButton({
  testId,
  visibility,
}: {
  testId: string
  visibility: PhoneLiveVisibility
}) {
  const { t } = useTranslation(['bible', 'songs'])
  const { hide, project } = visibility
  if (project) {
    return (
      <button
        type="button"
        onClick={project.onClick}
        disabled={project.isPending}
        aria-label={t('songs:preview.project')}
        data-testid={`${testId}-project`}
        className={`${PRIMARY} @container min-w-12 flex-1 gap-1.5 px-2 text-sm font-medium`}
      >
        {project.isPending ? (
          <Loader2 size={18} strokeWidth={1.5} className="animate-spin" />
        ) : (
          <MonitorUp
            size={18}
            strokeWidth={1.5}
            className="@min-[4rem]:@max-[5.5rem]:hidden"
          />
        )}
        {/* Too narrow for both: the word alone, then the icon alone. */}
        <span className="@max-[4rem]:sr-only">
          {t('songs:preview.project')}
        </span>
      </button>
    )
  }
  // Stop, in danger's rose (never the projector's red).
  return (
    <button
      type="button"
      onClick={hide.onClick}
      disabled={hide.busy}
      aria-label={t('controls.hide')}
      data-testid={`${testId}-hide`}
      className={`${TARGET} ml-auto w-12 bg-danger-tint text-danger enabled:active:bg-danger-fill enabled:active:text-white`}
    >
      {hide.busy ? (
        <Loader2 size={20} strokeWidth={1.5} className="animate-spin" />
      ) : (
        <Square size={16} strokeWidth={2} fill="currentColor" />
      )}
    </button>
  )
}

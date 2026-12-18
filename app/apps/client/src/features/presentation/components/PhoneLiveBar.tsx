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

/** One step button: what it does, whether it may, and whether it is busy. */
export interface PhoneLiveStep {
  go: () => void
  can: boolean
  busy: boolean
}

/** The button before previous: hide what is live, or show what waits (`project`). */
export interface PhoneLiveVisibility {
  hide: { onClick: () => void; can: boolean; busy: boolean }
  project?: { onClick: () => void; isPending: boolean }
}

interface PhoneLiveBarProps {
  /** The bar's own test id; its buttons are `<testId>-prev`, `-next`, … */
  containerTestId: string
  testId: string
  /** The small picture of what is live, opening the control room. */
  showsThumbnail: boolean
  /** Hide, previous and next; none for who may not present. */
  controls?: {
    prev: PhoneLiveStep
    next: PhoneLiveStep
    visibility: PhoneLiveVisibility
  }
}

const TARGET =
  'flex shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
const SECONDARY = `${TARGET} bg-field text-fg active:bg-hover`
const PRIMARY = `${TARGET} bg-primary text-white active:bg-primary/90`

/**
 * What is live at the bottom of a phone, in one low row: the way to the
 * control room (a small picture of it, then "Proiecție"), taking the row's
 * free room, and its kind's icon (a tap opens it, its name spoken and shown
 * as a tooltip), then Stop, previous and next under the thumb, previous and
 * next as tall as the row allows. Without the picture, next takes the free
 * room. The same row on every page, its own controls or the live strip.
 */
export function PhoneLiveBar({
  containerTestId,
  testId,
  showsThumbnail,
  controls,
}: PhoneLiveBarProps) {
  const { t } = useTranslation(['bible', 'songs'])
  const { data: state } = usePresentationState()
  const content = state && !state.isHidden ? state.temporaryContent : null
  // Next takes the row's free room. A waiting verse's Show takes it instead,
  // and previous and next narrow to leave its word room on a 390 px phone.
  const showsWaiting = !!controls?.visibility.project
  const showsControlRoom = showsThumbnail && !!content

  return (
    <div
      data-testid={containerTestId}
      className="flex items-center gap-1.5 px-3 py-1 bg-panel border-t border-line"
    >
      {showsControlRoom && (
        <LiveThumbnailButton testId={testId} wide={!showsWaiting} />
      )}
      <div
        className={`flex min-w-0 ${controls || showsControlRoom ? '' : 'flex-1'}`}
      >
        {content && (
          <ContentTypeButton
            temporaryContent={content}
            iconOnly
            testId={`${testId}-content`}
          />
        )}
      </div>
      {controls && (
        <div
          className={`flex min-w-0 items-center gap-1.5 ${showsControlRoom && !showsWaiting ? '' : 'flex-1'}`}
        >
          <VisibilityButton testId={testId} visibility={controls.visibility} />
          <button
            type="button"
            onClick={() => !controls.prev.busy && controls.prev.go()}
            disabled={!controls.prev.can || controls.visibility.hide.busy}
            aria-label={t('controls.prev')}
            title={t('controls.prev')}
            data-testid={`${testId}-prev`}
            className={`${SECONDARY} h-13 ${showsWaiting || showsControlRoom ? 'w-12' : 'w-14'}`}
          >
            <ChevronLeft size={24} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => !controls.next.busy && controls.next.go()}
            disabled={!controls.next.can || controls.visibility.hide.busy}
            aria-label={t('controls.next')}
            title={t('controls.next')}
            data-testid={`${testId}-next`}
            className={`${PRIMARY} h-13 ${showsControlRoom ? 'w-12' : showsWaiting ? 'w-14' : 'min-w-16 flex-1'}`}
          >
            <ChevronRight size={26} strokeWidth={2} />
          </button>
        </div>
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
        data-testid={`${testId}-project`}
        className={`${PRIMARY} @container h-11 min-w-11 flex-1 gap-1.5 px-3 text-sm font-medium`}
      >
        {project.isPending ? (
          <Loader2 size={18} strokeWidth={1.5} className="animate-spin" />
        ) : (
          <MonitorUp size={18} strokeWidth={1.5} />
        )}
        {/* Spoken only while the button is too narrow for icon and word. */}
        <span className="@max-[5.5rem]:sr-only">
          {t('songs:preview.project')}
        </span>
      </button>
    )
  }
  // Stop, in danger's rose (never the projector's red) while something can
  // be taken off the screens; grey while nothing can.
  return (
    <button
      type="button"
      onClick={hide.onClick}
      disabled={!hide.can || hide.busy}
      aria-label={t('controls.hide')}
      title={t('controls.hide')}
      data-testid={`${testId}-hide`}
      className={`${TARGET} h-11 w-11 bg-field text-fg-label enabled:bg-danger-tint enabled:text-danger enabled:active:bg-danger-fill enabled:active:text-white`}
    >
      {hide.busy ? (
        <Loader2 size={20} strokeWidth={1.5} className="animate-spin" />
      ) : (
        <Square size={16} strokeWidth={2} fill="currentColor" />
      )}
    </button>
  )
}

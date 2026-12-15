import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Loader2,
  MonitorUp,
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

/** The middle button: hide what is live, or show what waits (`project`). */
export interface PhoneLiveMiddle {
  hide: { onClick: () => void; can: boolean; busy: boolean }
  project?: { onClick: () => void; isPending: boolean }
}

interface PhoneLiveBarProps {
  /** The bar's own test id; its buttons are `<testId>-prev`, `-next`, … */
  containerTestId: string
  testId: string
  /** The small picture of what is live, opening the control room. */
  showsThumbnail: boolean
  /** Previous / hide / next; none for who may not present. */
  controls?: {
    prev: PhoneLiveStep
    next: PhoneLiveStep
    middle: PhoneLiveMiddle
  }
}

const ICON_BUTTON =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'

/**
 * What is live at the bottom of a phone, in one low row: a small picture of
 * it (a tap opens the control room) and its name (a tap opens it), then
 * previous, hide and next as icons under the thumb. The same row on every
 * page, its own controls or the live strip.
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

  return (
    <div
      data-testid={containerTestId}
      className="flex items-center gap-2 px-3 py-1.5 bg-panel border-t border-line"
    >
      {showsThumbnail && content && <LiveThumbnailButton testId={testId} />}
      {/* Its name, where a phone has room for more than a word of it. */}
      <div className="flex min-w-0 flex-1 max-[374px]:invisible">
        {content && <ContentTypeButton temporaryContent={content} />}
      </div>
      {controls && (
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => !controls.prev.busy && controls.prev.go()}
            disabled={!controls.prev.can || controls.middle.hide.busy}
            aria-label={t('controls.prev')}
            title={t('controls.prev')}
            data-testid={`${testId}-prev`}
            className={`${ICON_BUTTON} bg-field text-fg active:bg-hover`}
          >
            <ChevronLeft size={22} strokeWidth={1.75} />
          </button>
          <MiddleButton testId={testId} middle={controls.middle} />
          <button
            type="button"
            onClick={() => !controls.next.busy && controls.next.go()}
            disabled={!controls.next.can || controls.middle.hide.busy}
            aria-label={t('controls.next')}
            title={t('controls.next')}
            data-testid={`${testId}-next`}
            className={`${ICON_BUTTON} w-14 bg-primary text-white active:bg-indigo-700`}
          >
            <ChevronRight size={22} strokeWidth={1.75} />
          </button>
        </div>
      )}
    </div>
  )
}

function MiddleButton({
  testId,
  middle,
}: {
  testId: string
  middle: PhoneLiveMiddle
}) {
  const { t } = useTranslation(['bible', 'songs'])
  const { hide, project } = middle
  if (project) {
    return (
      <button
        type="button"
        onClick={project.onClick}
        disabled={project.isPending}
        data-testid={`${testId}-project`}
        className={`${ICON_BUTTON} w-auto gap-1.5 px-3 bg-primary text-white text-sm font-medium active:bg-indigo-700`}
      >
        {project.isPending ? (
          <Loader2 size={18} strokeWidth={1.5} className="animate-spin" />
        ) : (
          <MonitorUp size={18} strokeWidth={1.5} />
        )}
        {t('songs:preview.project')}
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={hide.onClick}
      disabled={!hide.can || hide.busy}
      aria-label={t('controls.hide')}
      title={t('controls.hide')}
      data-testid={`${testId}-hide`}
      className={`${ICON_BUTTON} bg-field text-fg active:bg-hover`}
    >
      {hide.busy ? (
        <Loader2 size={20} strokeWidth={1.5} className="animate-spin" />
      ) : (
        <EyeOff size={20} strokeWidth={1.5} />
      )}
    </button>
  )
}

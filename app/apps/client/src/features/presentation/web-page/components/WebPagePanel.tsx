import { Globe, List } from 'lucide-react'
import { type MouseEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { HurriedPressGuard } from './HurriedPressGuard'
import { type OnScreensControls, OnScreensStrip } from './OnScreensStrip'
import { PageOnScreensButton } from './PageOnScreensButton'
import { WebPageStage } from './WebPageStage'
import { WebPageStatus } from './WebPageStatus'
import { WebPageToolbar } from './WebPageToolbar'
import { WhenToShow } from './WhenToShow'
import { ControlRoomClock } from '../../components/ControlRoomClock'
import { LiveLamp } from '../../components/LiveLamp'
import { usePreviewScreen } from '../../hooks/usePreviewScreen'
import { useScreenSize } from '../../hooks/useScreenSize'
import { useJustChanged } from '../hooks/useJustChanged'
import { useNotLoadedWarning } from '../hooks/useNotLoadedWarning'
import { useWebPageInput } from '../hooks/useWebPageInput'
import { SectionBar } from '../section/components/SectionBar'
import { useSectionDraft } from '../section/hooks/useSectionDraft'
import type { WorkedWebPage } from '../types'
import { DOUBLE_PRESS_MS } from '../utils/doublePress'

interface WebPagePanelProps {
  page: WorkedWebPage
  controls: OnScreensControls
  /** The queue's column; hidden, the page takes its room. */
  isQueueShown: boolean
  onToggleQueue: () => void
}

/**
 * The control room's preview while the operator works on a web page: the page
 * large, a browser's row above it, and, until it is on the screens, what they
 * show under it. Show lies over a page just opened, then at the top right,
 * where the same button hides it.
 */
export function WebPagePanel({
  page,
  controls,
  isQueueShown,
  onToggleQueue,
}: WebPagePanelProps) {
  const { t } = useTranslation('presentation')
  useNotLoadedWarning(page)
  const [canControl, setCanControl] = useState(true)
  const send = useWebPageInput(page.id, canControl && page.status === 'ready')
  const { previewScreen } = usePreviewScreen()
  const size = useScreenSize(previewScreen) ?? { width: 1920, height: 1080 }
  const ratio = size.width / size.height
  const draft = useSectionDraft(page, size.width)
  const { isOnScreens } = page
  const { onHide, isHiding } = controls
  const isHeld = useJustChanged(
    `${page.isOnScreens} ${page.isUndecided}`,
    DOUBLE_PRESS_MS,
  )

  return (
    <div
      data-testid="web-page-panel"
      onMouseDown={keepKeyboard}
      className="@container relative bg-panel rounded-xl border border-line p-3 lg:p-4 lg:flex-1 flex flex-col min-h-0 min-w-0"
    >
      {isHeld && <HurriedPressGuard />}
      <div className="mb-3 flex min-h-9 shrink-0 flex-wrap items-center gap-3 @xl:flex-nowrap">
        <button
          type="button"
          aria-label={
            isQueueShown ? t('webPage.hideQueue') : t('webPage.showQueue')
          }
          aria-pressed={isQueueShown}
          onClick={onToggleQueue}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-colors hover:bg-hover"
        >
          <List size={16} strokeWidth={1.5} />
        </button>
        <span className="flex h-8 min-w-0 items-center gap-2 rounded-lg bg-field px-3 text-sm font-medium text-fg">
          <Globe
            size={16}
            strokeWidth={1.5}
            className="shrink-0 text-fg-label"
          />
          <span className="truncate" data-testid="web-page-title">
            {page.title}
          </span>
        </span>
        <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2 @xl:flex-nowrap">
          {!isOnScreens && (
            <span className="text-sm text-fg-label">
              {t('webPage.onlyYou')}
            </span>
          )}
          <ControlRoomClock />
          {isOnScreens && <LiveLamp isLive />}
          {!page.isUndecided && (
            <PageOnScreensButton
              key={page.id}
              page={page}
              onHide={onHide}
              isHiding={isHiding}
              isHeld={isHeld}
              draft={draft}
              className="h-9 px-4"
            />
          )}
        </div>
      </div>
      {draft.isSelecting ? (
        <SectionBar draft={draft} />
      ) : (
        <WebPageToolbar
          draft={draft}
          page={page}
          canControl={canControl}
          onControlChange={setCanControl}
        />
      )}
      <div className="grid min-h-40 place-items-center lg:flex-1 lg:min-h-0 lg:[container-type:size]">
        <div
          className={`relative w-full lg:w-[min(100cqw,calc(100cqh*var(--ratio)))] ${page.isUndecided ? 'min-h-44' : ''}`}
          style={
            { aspectRatio: ratio, '--ratio': ratio } as React.CSSProperties
          }
        >
          <WebPageStage
            page={page}
            pageWidth={size.width}
            canControl={canControl}
            send={send}
            draft={draft}
            // Escape is the way off the screens, whatever has the keyboard.
            onEscape={isOnScreens ? onHide : () => blurField()}
          />
          {!page.isUndecided && <WebPageStatus page={page} />}
          <WhenToShow key={page.id} page={page} />
        </div>
      </div>
      {isOnScreens ? (
        <p className="shrink-0 pt-3 text-center text-xs text-fg-hint">
          {draft.isSelecting
            ? t('webPage.section.waits')
            : canControl
              ? t('webPage.keysHint')
              : t('webPage.viewHint')}
        </p>
      ) : (
        <OnScreensStrip {...controls} isEscapeTaken={draft.isSelecting} />
      )}
    </div>
  )
}

/**
 * A button pressed with the mouse leaves the keyboard where it is: what one
 * goes on typing in the page after "+" is no shortcut of the app's.
 */
function keepKeyboard(event: MouseEvent) {
  if ((event.target as Element).closest('button')) event.preventDefault()
}

/** The keyboard goes back to the app. */
function blurField() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
}

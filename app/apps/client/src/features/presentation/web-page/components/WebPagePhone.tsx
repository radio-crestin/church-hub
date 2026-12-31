import {
  ArrowLeft,
  Crop,
  Eye,
  Keyboard,
  MousePointer2,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BackButton } from '~/ui/button'
import { ActionMenu } from '~/ui/menu'
import { PageHeader } from '~/ui/page'
import { HurriedPressGuard } from './HurriedPressGuard'
import { PageOnScreensButton } from './PageOnScreensButton'
import { WebPagePhoneBar } from './WebPagePhoneBar'
import { WebPageSound } from './WebPageSound'
import { WebPageStage } from './WebPageStage'
import { WebPageStatus } from './WebPageStatus'
import { IconButton } from './WebPageToolbar'
import { type PagePoint, WebPageTouchpad } from './WebPageTouchpad'
import { WebPageTypingField } from './WebPageTypingField'
import { WhenToShow } from './WhenToShow'
import { LiveLamp } from '../../components/LiveLamp'
import { usePreviewScreen } from '../../hooks/usePreviewScreen'
import { useScreenSize } from '../../hooks/useScreenSize'
import { useJustChanged } from '../hooks/useJustChanged'
import { useNotLoadedWarning } from '../hooks/useNotLoadedWarning'
import { useWebPageActions } from '../hooks/useWebPageActions'
import { useWebPageInput } from '../hooks/useWebPageInput'
import { SectionPhoneBar } from '../section/components/SectionPhoneBar'
import { useSectionDraft } from '../section/hooks/useSectionDraft'
import { workOnWebPage } from '../store/workedWebPage'
import type { WebPageInput, WorkedWebPage } from '../types'
import { DOUBLE_PRESS_MS } from '../utils/doublePress'
import { nextZoom, previousZoom } from '../utils/zoomSteps'

const TOOL =
  'flex h-12 w-11 min-[390px]:w-13 shrink-0 items-center justify-center rounded-[10px] bg-raised text-fg-label shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors active:bg-hover disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'

interface WebPagePhoneProps {
  page: WorkedWebPage
  onHide: () => void
  isHiding: boolean
}

/**
 * A web page worked from a phone: its Show and Hide, its picture, a touchpad
 * below it (a finger on the picture works too), the phone's keyboard when asked
 * for, and the live row at the bottom.
 */
export function WebPagePhone({ page, onHide, isHiding }: WebPagePhoneProps) {
  const { t } = useTranslation('presentation')
  useNotLoadedWarning(page)
  const { act } = useWebPageActions()
  const [canControl, setCanControl] = useState(true)
  const [isTyping, setIsTyping] = useState(false)
  const [pointer, setPointer] = useState<PagePoint>({ x: 0.5, y: 0.5 })
  const isReady = page.status === 'ready' && !page.isUndecided
  const { previewScreen } = usePreviewScreen()
  const size = useScreenSize(previewScreen) ?? { width: 1920, height: 1080 }
  const draft = useSectionDraft(page, size.width)
  const controls = canControl && isReady && !draft.isSelecting
  const sendToPage = useWebPageInput(page.id, controls)
  const [clicks, setClicks] = useState(0)
  const send = useCallback(
    (input: WebPageInput) => {
      if (input.kind === 'down') setClicks((count) => count + 1)
      sendToPage(input)
    },
    [sendToPage],
  )
  const isHeld = useJustChanged(
    `${page.isOnScreens} ${page.isUndecided}`,
    DOUBLE_PRESS_MS,
  )
  const { id, zoom } = page
  const address = page.url.replace(/^https?:\/\//, '').replace(/\/$/, '')

  return (
    <div
      className="relative flex h-full flex-col gap-3"
      data-testid="web-page-phone"
    >
      {isHeld && <HurriedPressGuard />}
      <PageHeader
        title={page.title}
        back={
          <BackButton
            destination={t('controlRoom.title')}
            onClick={() => workOnWebPage(null)}
          />
        }
        meta={address}
        actions={
          <>
            <IconButton
              label={t('webPage.reload')}
              onClick={() => act.mutate({ id, action: 'reload' })}
            >
              <RotateCw size={22} strokeWidth={1.5} />
            </IconButton>
            <ActionMenu
              label={t('webPage.more')}
              items={[
                {
                  id: 'mode',
                  label: canControl
                    ? t('webPage.viewOnly')
                    : t('webPage.control'),
                  icon: canControl ? (
                    <Eye size={18} strokeWidth={1.5} />
                  ) : (
                    <MousePointer2 size={18} strokeWidth={1.5} />
                  ),
                  onSelect: () => setCanControl(!canControl),
                },
                {
                  id: 'close',
                  label: t('webPage.close'),
                  icon: <X size={18} strokeWidth={1.5} />,
                  onSelect: () => act.mutate({ id, action: 'close' }),
                },
              ]}
            />
          </>
        }
      />
      <div className="flex h-11 shrink-0 items-center justify-between gap-2">
        {page.isOnScreens ? (
          <LiveLamp isLive />
        ) : (
          <span className="text-sm text-fg-label">{t('webPage.onlyYou')}</span>
        )}
        {!page.isUndecided && (
          <PageOnScreensButton
            key={page.id}
            page={page}
            onHide={onHide}
            isHiding={isHiding}
            isHeld={isHeld}
            draft={draft}
            className="h-11 px-4"
          />
        )}
      </div>
      <div
        className={`relative w-full shrink-0 ${page.isUndecided ? 'min-h-44' : ''}`}
        style={{ aspectRatio: size.width / size.height }}
      >
        <WebPageStage
          page={page}
          pageWidth={size.width}
          canControl={canControl}
          send={send}
          draft={draft}
        />
        {controls && (
          <MousePointer2
            size={18}
            strokeWidth={1.5}
            aria-hidden
            className="pointer-events-none absolute fill-white text-black"
            style={{ left: `${pointer.x * 100}%`, top: `${pointer.y * 100}%` }}
          />
        )}
        {!page.isUndecided && <WebPageStatus page={page} />}
        <WhenToShow key={page.id} page={page} />
      </div>
      {draft.isSelecting && (
        <SectionPhoneBar
          draft={draft}
          hasSection={page.section !== null}
          isOnScreens={page.isOnScreens}
        />
      )}
      <div
        className={`flex shrink-0 flex-wrap items-center justify-between gap-x-1.5 gap-y-2 ${draft.isSelecting ? 'hidden' : ''}`}
      >
        <button
          type="button"
          aria-label={t('webPage.back')}
          disabled={!page.canGoBack}
          onClick={() => act.mutate({ id, action: 'back' })}
          className={TOOL}
        >
          <ArrowLeft size={20} strokeWidth={1.5} />
        </button>
        <div className="flex h-12 items-center rounded-[10px] bg-raised shadow-[inset_0_0_0_1px_var(--color-line)]">
          <button
            type="button"
            aria-label={t('webPage.smaller')}
            onClick={() =>
              act.mutate({ id, action: 'zoom', percent: previousZoom(zoom) })
            }
            className="flex h-12 w-11 items-center justify-center text-fg-label"
          >
            <ZoomOut size={20} strokeWidth={1.5} />
          </button>
          <span className="hidden w-11 text-center text-sm font-medium tabular-nums text-fg min-[430px]:inline">
            {zoom}%
          </span>
          <button
            type="button"
            aria-label={t('webPage.larger')}
            onClick={() =>
              act.mutate({ id, action: 'zoom', percent: nextZoom(zoom) })
            }
            className="flex h-12 w-11 items-center justify-center text-fg-label"
          >
            <ZoomIn size={20} strokeWidth={1.5} />
          </button>
        </div>
        <WebPageSound
          key={id}
          page={page}
          iconSize={20}
          className="flex h-12 items-center rounded-[10px] bg-raised shadow-[inset_0_0_0_1px_var(--color-line)]"
          buttonClassName="flex h-12 w-11 items-center justify-center rounded-[10px] text-fg-label focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
        <button
          type="button"
          data-testid="web-page-section-start"
          aria-label={t('webPage.section.title')}
          aria-pressed={page.section !== null}
          disabled={page.status !== 'ready'}
          onClick={draft.start}
          className={`${TOOL} aria-pressed:bg-selected aria-pressed:text-fg`}
        >
          <Crop size={20} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          aria-label={t('webPage.keyboard')}
          aria-pressed={isTyping}
          disabled={!controls}
          onClick={() => setIsTyping(!isTyping)}
          className={`${TOOL} aria-pressed:bg-selected aria-pressed:text-fg`}
        >
          <Keyboard size={20} strokeWidth={1.5} />
        </button>
      </div>
      {controls ? (
        <WebPageTouchpad
          send={send}
          pointer={pointer}
          onPointerChange={setPointer}
          small={isTyping}
        />
      ) : (
        isReady &&
        !draft.isSelecting && (
          <p className="text-center text-sm text-fg-hint">
            {t('webPage.viewHint')}
          </p>
        )
      )}
      {controls && isTyping && (
        <WebPageTypingField send={send} clicks={clicks} />
      )}
      <WebPagePhoneBar page={page} onHide={onHide} isHiding={isHiding} />
    </div>
  )
}

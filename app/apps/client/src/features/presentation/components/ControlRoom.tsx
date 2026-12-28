import { useNavigate } from '@tanstack/react-router'
import { Eraser, EyeOff, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { hasPcTools } from '~/features/app-runtime'
import { CountdownBar } from '~/features/countdown/components/CountdownBar'
import { ShowCountdownButton } from '~/features/countdown/components/ShowCountdownButton'
import { useCanShowCountdown } from '~/features/countdown/hooks/useCanShowCountdown'
import { isCountdownShown } from '~/features/countdown/utils/isCountdownShown'
import { ShareButton } from '~/features/shared-links'
import { LastSongButton } from '~/features/songs/components/LastSongButton'
import { useLastSongShown } from '~/features/songs/hooks/useLastSongShown'
import { useIsPhone } from '~/hooks/useIsPhone'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { KeyboardShortcutBadge } from '~/ui/kbd'
import { PageHeader } from '~/ui/page'
import { ContentTypeButton } from './ContentTypeButton'
import { ControlRoomClock } from './ControlRoomClock'
import { ControlRoomPhoneMenu } from './ControlRoomPhoneMenu'
import { LivePreview } from './LivePreview'
import { OpenScreenMenu } from './OpenScreenMenu'
import { PhoneSlideControls } from './PhoneSlideControls'
import { PreviewNavControls } from './PreviewNavControls'
import { PreviewScreenPicker } from './PreviewScreenPicker'
import { PreviewStage } from './PreviewStage'
import {
  type LiveProgramSteps,
  useCanPresent,
  useClearSlide,
  useMoveLive,
  usePresentationState,
} from '../hooks'
import {
  useClearSlideHighlights,
  useSlideHighlights,
} from '../hooks/useSlideHighlights'
import { ScreenShareButton } from '../screen-share'
import { hasScreenContent } from '../utils/hasScreenContent'

const HEADER_BUTTON_CLASS =
  'flex items-center gap-1.5 h-8 px-3 text-sm font-medium text-fg bg-raised shadow-[inset_0_0_0_1px_var(--color-line)] rounded-lg hover:bg-hover disabled:opacity-50 transition-colors'
const ICON_BUTTON_CLASS =
  'flex items-center justify-center h-8 w-8 rounded-lg text-fg-label hover:bg-hover hover:text-fg disabled:opacity-50 transition-colors'

interface ControlRoomProps {
  /** The program whose step is on the screens: the phone's arrows walk it. */
  liveProgram: LiveProgramSteps | null
  /**
   * Nothing is on the screens, but `liveProgram` is a queue with items: Next
   * starts it, its list beside the preview showing with what.
   */
  queueWaits?: boolean
  /**
   * The queue, or the program running, beside the preview (under it on a
   * phone): what the operator follows and steps through. It fills the column
   * and scrolls its own list.
   */
  playlist?: ReactNode
  /** The playlist's name, for screen readers. */
  playlistTitle?: string
}

export function ControlRoom({
  liveProgram,
  queueWaits = false,
  playlist,
  playlistTitle,
}: ControlRoomProps) {
  const { t } = useTranslation(['presentation', 'common'])
  const navigate = useNavigate()
  // A phone has no arrow keys: previous, hide and next sit at the bottom.
  const isPhone = !useMediaQuery('(min-width: 1024px)')
  const hasPhoneTopBar = useIsPhone()
  const { goNext, goPrev, isMoving } = useMoveLive(liveProgram)
  // Who only follows the screens (Worship team) sees them without controls.
  const canPresent = useCanPresent()

  const { data: state } = usePresentationState()
  const clearSlide = useClearSlide()
  const canShowCountdown = useCanShowCountdown()
  const countdown = state?.temporaryContent?.countdown

  // Highlight management (auto-clear is handled globally in AppLayout)
  const { data: highlights } = useSlideHighlights()
  const clearHighlights = useClearSlideHighlights()
  const hasHighlights = highlights && highlights.length > 0

  const hasTemporaryContent = !!state?.temporaryContent
  const isHidden = state?.isHidden ?? true
  const hasContent = hasScreenContent(state)

  // Hide covers what is on the projection, as Escape does.
  const handleHide = () => clearSlide.mutate()

  // What the LIVE lamp reports, and when the controls are there: something is
  // on the projection right now. With nothing on it this page can't say what a
  // Show or Next would bring up, so it offers neither, but for a queue that
  // waits: its Next is there (not on a phone, whose bar is gone then: a tap on
  // the queue's item starts it). Stopping the content
  // leaves the screen unhidden with only the clock on it, which is not live.
  const isLive = !isHidden && hasContent
  // Prev/Next walk the live presentation, else the song or passage on screen.
  const canMove = !!liveProgram || (hasTemporaryContent && !isHidden)

  // What is on the screens, by name; nothing there, the song shown last.
  const lastSongShown = useLastSongShown()
  const contentOnScreen = isHidden ? null : state?.temporaryContent
  const lastSong = state && !contentOnScreen ? lastSongShown : null
  const renderContentButton = () => {
    if (contentOnScreen)
      return <ContentTypeButton temporaryContent={contentOnScreen} />
    if (!lastSong) return null
    return (
      <LastSongButton
        title={lastSong.title}
        onOpen={() =>
          navigate({
            to: '/songs/$songId',
            params: { songId: String(lastSong.id) },
          })
        }
        testId="control-room-open-last"
      />
    )
  }

  return (
    <div className="flex flex-col h-full gap-4">
      <PageHeader
        title={t('presentation:controlRoom.title')}
        // Sharing a screen is the church PC's: nothing else can capture or
        // send one
        actions={
          hasPhoneTopBar ? (
            <>
              <OpenScreenMenu />
              {(hasPcTools() || canShowCountdown) && <ControlRoomPhoneMenu />}
            </>
          ) : (
            <div className="flex items-center gap-2">
              <ShowCountdownButton />
              <OpenScreenMenu />
              {hasPcTools() && <ShareButton testId="control-room-share-live" />}
              {hasPcTools() && canPresent && <ScreenShareButton />}
            </div>
          )
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:flex-1 lg:min-h-0">
        {/* Preview Section */}
        <div
          data-testid="control-room-panel"
          className="bg-panel rounded-xl border border-line p-3 lg:p-4 lg:flex-1 flex flex-col min-h-0 min-w-0"
        >
          <div
            className={`flex items-center justify-between mb-3 shrink-0 gap-x-4 gap-y-2 ${lastSong ? 'flex-wrap' : ''}`}
          >
            {/* LEFT: Content Button; the last song's takes a line of its own
                where the clock would leave no room for its name */}
            <div
              className={`flex items-center gap-2 min-w-0 flex-1 ${lastSong ? 'basis-72' : ''}`}
            >
              {renderContentButton()}
            </div>

            {/* RIGHT: LIVE + Controls: on two lines rather than out of view */}
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <ControlRoomClock />
              {/* LIVE Indicator */}
              <div
                data-testid="control-room-live"
                data-live={isLive ? 'true' : 'false'}
                className="flex items-center gap-1.5 h-8 px-2"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isLive ? 'bg-live' : 'bg-fg-hint'
                  }`}
                />
                <span
                  className={`text-xs font-medium ${
                    isLive ? 'text-live' : 'text-fg-hint'
                  }`}
                >
                  {t('common:indicators.live')}
                </span>
              </div>
              {/* Clear Highlights Button */}
              {hasHighlights && canPresent && (
                <button
                  type="button"
                  onClick={() => clearHighlights.mutate()}
                  disabled={clearHighlights.isPending}
                  className={ICON_BUTTON_CLASS}
                  aria-label={t('presentation:controls.clearHighlights')}
                >
                  {clearHighlights.isPending ? (
                    <Loader2
                      size={16}
                      strokeWidth={1.5}
                      className="animate-spin"
                    />
                  ) : (
                    <Eraser size={16} strokeWidth={1.5} />
                  )}
                </button>
              )}
              {/* On a desktop the screen picker sits in the Previous / Next row */}
              {isPhone && <PreviewScreenPicker placement="down" />}
              {/* Hide Button (on a phone, in the bottom bar) */}
              {isLive && canPresent && !isPhone && (
                <button
                  type="button"
                  onClick={handleHide}
                  disabled={clearSlide.isPending}
                  className={HEADER_BUTTON_CLASS}
                  data-tooltip={`${t('presentation:controls.hide')} (Esc)`}
                >
                  {clearSlide.isPending ? (
                    <Loader2
                      size={16}
                      strokeWidth={1.5}
                      className="animate-spin"
                    />
                  ) : (
                    <EyeOff size={16} strokeWidth={1.5} />
                  )}
                  <span>{t('presentation:controls.hide')}</span>
                  <KeyboardShortcutBadge shortcut="Escape" />
                </button>
              )}
            </div>
          </div>

          {isLive && canPresent && isCountdownShown(countdown) && (
            <CountdownBar countdown={countdown} />
          )}

          {/* Previous / Next walk the live presentation (on a phone, in the bottom bar) */}
          <PreviewStage
            controls={
              !isPhone && (
                <PreviewNavControls
                  onPrev={goPrev}
                  onNext={goNext}
                  canPrev={isLive ? canMove : !!liveProgram?.canNavigatePrev}
                  canNext={canMove}
                  isBusy={isMoving}
                  showSteps={isLive || queueWaits}
                  testIdPrefix="control-room"
                />
              )
            }
          >
            <LivePreview />
          </PreviewStage>
        </div>

        {playlist && (
          <aside
            aria-label={playlistTitle}
            data-testid="control-room-playlist"
            className="bg-panel rounded-xl border border-line p-3 lg:p-4 lg:order-first lg:w-[30rem] lg:shrink-0 lg:min-h-0 lg:flex lg:flex-col"
          >
            {playlist}
          </aside>
        )}
      </div>

      {isPhone && (
        <PhoneSlideControls
          testId="control-room-phone"
          keepsTabBar
          onPrev={goPrev}
          onNext={goNext}
          canPrev={canMove}
          canNext={canMove}
          isNavigating={isMoving}
          onHide={handleHide}
          isHiding={clearSlide.isPending}
        />
      )}
    </div>
  )
}

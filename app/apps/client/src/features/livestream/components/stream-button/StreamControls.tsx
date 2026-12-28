import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isMIDIShortcut, useAppShortcuts } from '~/features/keyboard-shortcuts'
import { KeyboardShortcutBadge } from '~/ui/kbd'
import { ConfirmModal } from '~/ui/modal'
import { StreamButtonDetail } from './StreamButtonDetail'
import { StreamStateIcon } from './StreamStateIcon'
import {
  STREAM_BUTTON_LABELS,
  STREAM_STATE_LABELS,
  type StreamState,
} from './streamState'
import {
  useOBSConnection,
  useStreaming,
  useStreamSourceConfig,
  useYouTubeAuth,
} from '../../hooks'

/**
 * The Live Stream page's one big button: starts the livestream, cancels a
 * start under way (once agreed to), stops a running one. Its icon and the line
 * under its name show which; its size and their places never change.
 */
export function StreamControls() {
  const { t } = useTranslation('livestream')
  const { isAuthenticated } = useYouTubeAuth()
  const { isConnected } = useOBSConnection()
  const {
    start,
    stop,
    isStarting,
    isStopping,
    streamStartProgress,
    isLive,
    videoStatus,
  } = useStreaming()
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)

  // Through Church Hub (OBS → Church Hub, Camera) the web stream needs
  // neither YouTube nor a connected OBS.
  const { config } = useStreamSourceConfig()
  const hasConnection =
    isAuthenticated ||
    isConnected ||
    (!!config && config.source !== 'obs-direct')

  // Once the start reports its steps, the button offers to cancel it.
  const canCancel =
    !!streamStartProgress &&
    streamStartProgress.step !== 'completed' &&
    streamStartProgress.step !== 'error'

  const state = ((): StreamState => {
    if (isStopping) return 'stopping'
    if (isLive) return 'live'
    return isStarting || canCancel ? 'starting' : 'idle'
  })()
  // Live only once viewers see it: on YouTube, by YouTube's word.
  const videoState = videoStatus?.state
  const isOnAir = state === 'live' && (!videoState || videoState === 'live')
  const icon = ((): StreamState => {
    if (state !== 'live' || isOnAir) return state
    return videoState === 'waiting' || videoState === 'needs-go-live'
      ? 'starting'
      : 'idle'
  })()
  const isLocked = state === 'idle' && !hasConnection
  const detailId = useId()
  const isDisabled =
    isLocked || state === 'stopping' || (state === 'starting' && !canCancel)

  // The keyboard's shortcut for what a press does now (a MIDI one says little).
  const { shortcuts } = useAppShortcuts()
  const action = { idle: 'startLive', live: 'stopLive' } as const
  const shortcut =
    state === 'idle' || state === 'live'
      ? shortcuts.actions[action[state]]
      : undefined
  const keys = shortcut?.enabled
    ? shortcut.shortcuts.find((keys) => !isMIDIShortcut(keys))
    : undefined

  const handleClick = () => {
    if (state === 'live') stop()
    else if (state === 'starting') setShowCancelConfirm(true)
    else start()
  }

  return (
    <div className="shrink-0 @2xl:w-80">
      <button
        type="button"
        onClick={handleClick}
        disabled={isDisabled}
        data-testid="stream-button"
        data-state={state}
        aria-label={t(STREAM_BUTTON_LABELS[state])}
        aria-describedby={detailId}
        className="relative flex h-52 w-full flex-col items-center justify-center overflow-hidden rounded-xl bg-stream-fill px-4 pt-5 text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white enabled:hover:bg-stream-fill-hover disabled:cursor-not-allowed xl:h-44"
      >
        {/* Locked, only these dim: the line under them says what to do. */}
        <span
          className={`flex flex-col items-center gap-2 text-xl font-semibold lg:text-2xl ${isLocked ? 'opacity-50' : ''}`}
        >
          <StreamStateIcon state={icon} />
          {t(STREAM_BUTTON_LABELS[state])}
        </span>
        <StreamButtonDetail
          id={detailId}
          state={state}
          isLocked={isLocked}
          videoState={videoState}
          progress={streamStartProgress}
        />
        {keys && (
          <span className="absolute right-3 top-3 hidden lg:block">
            <KeyboardShortcutBadge shortcut={keys} className="text-white" />
          </span>
        )}
      </button>
      <span role="status" className="sr-only">
        {(state !== 'live' || isOnAir) && t(STREAM_STATE_LABELS[state])}
      </span>

      <ConfirmModal
        isOpen={showCancelConfirm}
        title={t('stream.cancelConfirm.title')}
        message={t('stream.cancelConfirm.message')}
        confirmLabel={t('stream.cancelConfirm.confirm')}
        cancelLabel={t('stream.cancelConfirm.cancel')}
        onConfirm={() => {
          setShowCancelConfirm(false)
          stop()
        }}
        onCancel={() => setShowCancelConfirm(false)}
        variant="danger"
        testId="cancel-start-dialog"
      />
    </div>
  )
}

import { Radio, Square } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isMIDIShortcut, useAppShortcuts } from '~/features/keyboard-shortcuts'
import { useIsPhone } from '~/hooks/useIsPhone'
import { KeyboardShortcutBadge } from '~/ui/kbd'
import { PHONE_BAR_WORD } from '~/ui/layout/phone-bar-label'
import { ConfirmModal } from '../../../ui/modal'
import {
  useOBSConnection,
  useStreaming,
  useStreamSourceConfig,
  useYouTubeAuth,
} from '../hooks'

export function StreamControls() {
  const { t } = useTranslation('livestream')
  const isPhone = useIsPhone()
  const { isAuthenticated } = useYouTubeAuth()
  const { isConnected } = useOBSConnection()
  const { start, stop, isStarting, isStopping, streamStartProgress, isLive } =
    useStreaming()
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)

  // Get stream shortcuts for display (keyboard shortcuts only, no MIDI)
  const { shortcuts } = useAppShortcuts()
  const startLiveShortcut = useMemo(() => {
    const action = shortcuts.actions.startLive
    if (!action?.enabled) return undefined
    const keyboardShortcut = action.shortcuts.find((s) => !isMIDIShortcut(s))
    return keyboardShortcut
  }, [shortcuts])
  const stopLiveShortcut = useMemo(() => {
    const action = shortcuts.actions.stopLive
    if (!action?.enabled) return undefined
    const keyboardShortcut = action.shortcuts.find((s) => !isMIDIShortcut(s))
    return keyboardShortcut
  }, [shortcuts])

  // Through Church Hub (OBS → Church Hub, Camera) the web stream needs
  // neither YouTube nor a connected OBS.
  const { config } = useStreamSourceConfig()
  const hasConnection =
    isAuthenticated ||
    isConnected ||
    (!!config && config.source !== 'obs-direct')
  const canStart = hasConnection && !isLive

  const isStartingStream =
    streamStartProgress &&
    streamStartProgress.step !== 'completed' &&
    streamStartProgress.step !== 'error'

  const handleButtonClick = () => {
    if (isStartingStream) {
      setShowCancelConfirm(true)
    } else if (canStart && !isStarting) {
      start()
    }
  }

  const handleCancelConfirm = () => {
    setShowCancelConfirm(false)
    stop()
  }

  // Once the start reports its steps, the button offers to cancel it.
  const isButtonDisabled = !hasConnection || (isStarting && !isStartingStream)

  // A phone's top bar has room for one word: "Start", "Stop".
  const isGoingLive = isStarting || !!isStartingStream
  const startLabel = t(isGoingLive ? 'stream.starting' : 'stream.startStream')
  const stopLabel = t(isStopping ? 'stream.stopping' : 'stream.stopStream')

  const startButton = (
    <button
      onClick={handleButtonClick}
      disabled={isButtonDisabled}
      aria-label={isPhone ? startLabel : undefined}
      data-tooltip={hasConnection ? undefined : t('stream.connectRequired')}
      className={`inline-flex h-8 touch:h-11 items-center justify-center rounded-lg px-3 text-sm font-medium text-white transition-colors ${
        hasConnection
          ? 'bg-primary hover:bg-primary/90 disabled:cursor-not-allowed'
          : 'bg-primary opacity-50 cursor-not-allowed'
      }`}
    >
      <span className="flex items-center gap-2">
        <Radio size={16} strokeWidth={1.5} className="max-md:hidden" />
        <span className={PHONE_BAR_WORD}>
          {isPhone && !isGoingLive ? t('stream.start') : startLabel}
        </span>
        {startLiveShortcut && !isGoingLive && (
          <KeyboardShortcutBadge
            shortcut={startLiveShortcut}
            className="text-white/80"
          />
        )}
      </span>
    </button>
  )

  return (
    <>
      <div className="flex items-center">
        {!isLive ? (
          startButton
        ) : (
          <button
            onClick={() => stop()}
            disabled={isStopping}
            aria-label={isPhone ? stopLabel : undefined}
            className="inline-flex h-8 touch:h-11 items-center justify-center rounded-lg px-3 text-sm font-medium text-white bg-danger-fill hover:bg-danger-fill/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <span className="flex items-center gap-2">
              <Square
                size={14}
                strokeWidth={1.75}
                className="fill-current max-md:hidden"
              />
              <span className={PHONE_BAR_WORD}>
                {isPhone && !isStopping ? t('stream.stop') : stopLabel}
              </span>
              {stopLiveShortcut && !isStopping && (
                <KeyboardShortcutBadge
                  shortcut={stopLiveShortcut}
                  className="text-white/80"
                />
              )}
              <span className="inline-flex h-1.5 w-1.5 rounded-full bg-white" />
            </span>
          </button>
        )}
      </div>

      <ConfirmModal
        isOpen={showCancelConfirm}
        title={t('stream.cancelConfirm.title')}
        message={t('stream.cancelConfirm.message')}
        confirmLabel={t('stream.cancelConfirm.confirm')}
        cancelLabel={t('stream.cancelConfirm.cancel')}
        onConfirm={handleCancelConfirm}
        onCancel={() => setShowCancelConfirm(false)}
        variant="danger"
        testId="cancel-start-dialog"
      />
    </>
  )
}

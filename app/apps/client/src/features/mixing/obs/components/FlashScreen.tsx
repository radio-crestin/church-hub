import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { useOnPageReturn } from '~/hooks/useOnPageReturn'
import { Button } from '~/ui/button/Button'
import { createLogger } from '~/utils/logger'
import { callMixingTool } from '../../agents/service/callMixingTool'
import type { SyncPattern } from '../types'
import {
  createAudioContext,
  playSignal,
  type SignalFrame,
} from '../utils/syncSignal'

type Phase = 'intro' | 'starting' | 'playing' | 'error'

const logger = createLogger('mixing:obs-flash')

const signal = <T,>(event: 'ready' | 'switch' | 'done' | 'cancel') =>
  callMixingTool<T>('obs_sync_signal', { event })

/** Out of full screen, if the flash went into it; a refusal leaves only the overlay, which closes anyway. */
const leaveFullscreen = () => {
  if (!document.fullscreenElement) return
  document
    .exitFullscreen()
    .catch((error) => logger.warn('Could not leave full screen', error))
}

/**
 * This screen as the test signal: black, a white flash with each beep.
 * Starting it tells OBS to record (obs_sync_signal); closing it mid-test
 * cancels the test. Always dark, whatever the app's theme.
 */
export function FlashScreen({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('mixing')
  const [phase, setPhase] = useState<Phase>('intro')
  const [error, setError] = useState('')
  const [frame, setFrame] = useState<SignalFrame>({
    lit: false,
    countdown: null,
  })
  const abort = useRef(new AbortController())
  const playing = phase === 'playing' || phase === 'starting'
  const playingRef = useRef(false)
  playingRef.current = playing

  const close = () => {
    abort.current.abort()
    // Stopped mid-test: the recording is no use.
    if (playingRef.current)
      signal('cancel').catch((error) =>
        logger.warn('Could not cancel the sync test', error),
      )
    leaveFullscreen()
    onClose()
  }
  const closeRef = useRef(close)
  closeRef.current = close

  // Left mid-test, its page comes back without the test.
  useOnPageReturn(() => {
    abort.current = new AbortController()
    if (playingRef.current) onClose()
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    const controller = abort.current
    return () => {
      window.removeEventListener('keydown', onKey)
      controller.abort()
    }
  }, [])

  const start = async () => {
    setPhase('starting')
    try {
      const ctx = createAudioContext()
      await ctx.resume()
      // Full screen is a nicety: the overlay already covers the page.
      await document.documentElement
        .requestFullscreen?.()
        .catch((error) => logger.warn('Full screen was refused', error))
      const { pattern } = await signal<{ pattern: SyncPattern }>('ready')
      setPhase('playing')
      await playSignal(
        ctx,
        pattern,
        setFrame,
        () =>
          void signal('switch').catch((error) =>
            logger.warn('OBS did not change to the other sound', error),
          ),
        abort.current.signal,
      )
      void ctx.close()
      if (abort.current.signal.aborted) return
      await signal('done')
      leaveFullscreen()
      onClose()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem))
      setPhase('error')
    }
  }

  return createPagePortal(
    <div
      className={`dark fixed inset-0 z-[60] flex items-center justify-center ${frame.lit ? 'bg-flash' : 'bg-slide'}`}
      data-testid="obs-flash-screen"
      data-lit={frame.lit || undefined}
      role="dialog"
      aria-modal="true"
      aria-label={t('cameras.flash.title')}
    >
      {!frame.lit && (
        <button
          type="button"
          onClick={close}
          aria-label={t('cameras.flash.close')}
          className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-lg text-fg-label hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          <X className="h-5 w-5" strokeWidth={1.5} />
        </button>
      )}
      {(phase === 'intro' || phase === 'error') && (
        <div className="flex max-w-md flex-col gap-3 px-6 text-center text-sm text-fg-label">
          <h2 className="text-lg font-semibold text-fg">
            {t('cameras.flash.title')}
          </h2>
          <p>{t('cameras.flash.aim')}</p>
          <p>{t('cameras.flash.count')}</p>
          {phase === 'error' && (
            <p role="alert" className="text-fg-body">
              {error}
            </p>
          )}
          <Button
            size="lg"
            onClick={() => void start()}
            data-testid="obs-flash-start"
            className="mt-3 w-full"
          >
            {phase === 'error'
              ? t('cameras.flash.retry')
              : t('cameras.flash.start')}
          </Button>
        </div>
      )}
      {phase === 'starting' && (
        <p className="text-sm text-fg-label">{t('cameras.flash.starting')}</p>
      )}
      {phase === 'playing' && frame.countdown !== null && (
        <p
          className="text-8xl font-light tabular-nums text-fg-hint"
          aria-live="polite"
        >
          {frame.countdown}
        </p>
      )}
    </div>,
    document.body,
  )
}

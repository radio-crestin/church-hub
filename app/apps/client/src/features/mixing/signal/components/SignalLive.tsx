import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useWakeLock } from '~/features/shared-screens/viewer/useWakeLock'
import { createLogger } from '~/utils/logger'
import { SignalLevel } from './SignalLevel'
import { SignalMessageCard } from './SignalMessageCard'
import { SignalOwnFile } from './SignalOwnFile'
import { SignalPlayButton } from './SignalPlayButton'
import { SignalPromptCard } from './SignalPromptCard'
import { SignalSteps } from './SignalSteps'
import { useSignalPlayer } from '../hooks/useSignalPlayer'
import { reportPhone } from '../service/reportPhone'
import type { SignalPageView } from '../types'

const logger = createLogger('mixing:signal-page')

interface SignalLiveProps {
  id: string
  view: SignalPageView
  levelDb: number | null
}

/** The page while the check runs: the mic to walk to, Play, "I'm at the mic", the desk's advice. */
export function SignalLive({ id, view, levelDb }: SignalLiveProps) {
  const { t } = useTranslation('mixing')
  const player = useSignalPlayer(id, view.signal.kind)
  const [atMicStep, setAtMicStep] = useState(-1)
  const [failure, setFailure] = useState<string | null>(null)
  const shownStep = useRef(view.step)
  const step = view.steps[view.step] ?? { label: '…' }
  const upcoming = view.steps[view.step + 1]
  useWakeLock(true)

  const report = (state: 'playing' | 'stopped' | 'at-mic') =>
    reportPhone(id, {
      state,
      step: view.step,
      source: player.playing?.source ?? 'signal',
      ...(player.playing?.fileName && { fileName: player.playing.fileName }),
    })

  // The desk moved on to the next mic: stop, and buzz so the person looks.
  useEffect(() => {
    if (shownStep.current === view.step) return
    shownStep.current = view.step
    player.stop()
    navigator.vibrate?.(60)
  }, [view.step, player.stop])

  const toggle = () => {
    if (player.playing) {
      report('stopped')
      player.stop()
      return
    }
    setFailure(null)
    player
      .play()
      .then(() =>
        reportPhone(id, {
          state: 'playing',
          step: view.step,
          source: 'signal',
        }),
      )
      .catch((error) => {
        logger.warn('The signal did not play', error)
        setFailure(String(error?.message ?? error))
      })
  }

  const signalName = t(`signal.kinds.${view.signal.kind}`)
  const said = atMicStep === view.step
  const status = player.loading
    ? t('signal.loading')
    : player.playing
      ? t('signal.playingTapToStop', {
          what: player.playing.fileName ?? signalName,
        })
      : t('signal.playsUntil', { signal: player.ownName ?? signalName })

  return (
    <div className="flex flex-1 flex-col gap-5">
      <SignalSteps view={view} />
      <section>
        <p className="text-sm text-fg-hint">{t('signal.goTo')}</p>
        <h1
          data-testid="signal-label"
          className="text-lg font-semibold text-fg [overflow-wrap:anywhere]"
        >
          {step.label}
        </h1>
        {step.detail && <p className="text-sm text-fg-label">{step.detail}</p>}
        <p className="mt-3 text-base text-fg-body">
          {step.instruction ?? t('signal.defaultInstruction')}
        </p>
      </section>

      {view.prompt ? (
        <SignalPromptCard
          key={view.prompt.id}
          prompt={view.prompt}
          onTap={() =>
            reportPhone(id, {
              state: 'tapped',
              step: view.step,
              source: 'signal',
              promptId: view.prompt?.id,
            })
          }
          onSkip={() =>
            reportPhone(id, {
              state: 'skipped',
              step: view.step,
              source: 'signal',
              promptId: view.prompt?.id,
            })
          }
        />
      ) : (
        <section className="flex flex-col items-center gap-3 py-2">
          <SignalPlayButton
            playing={player.playing !== null}
            disabled={player.loading}
            onClick={toggle}
          />
          <p
            data-testid="signal-status"
            className="text-center text-sm text-fg-label"
          >
            {failure ? t('signal.cantPlay', { error: failure }) : status}
          </p>
          {player.playing && (
            <button
              type="button"
              disabled={said}
              data-testid="signal-at-mic"
              onClick={() => {
                setAtMicStep(view.step)
                report('at-mic')
                navigator.vibrate?.(30)
              }}
              className="h-12 rounded-xl px-6 text-base font-semibold text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)] disabled:text-fg-hint"
            >
              {said ? t('signal.listening') : t('signal.atMic')}
            </button>
          )}
        </section>
      )}

      {levelDb !== null && <SignalLevel db={levelDb} />}
      {view.message && <SignalMessageCard message={view.message} />}
      {view.allowOwnFile && !view.prompt && (
        <SignalOwnFile
          ownName={player.ownName}
          onFile={async (file) => {
            await player.playFile(file)
            reportPhone(id, {
              state: 'playing',
              step: view.step,
              source: 'own-file',
              fileName: file.name,
            })
          }}
          onBack={() => {
            if (player.playing) report('stopped')
            player.stop()
            player.backToSignal()
          }}
        />
      )}
      {upcoming && !view.prompt && (
        <p className="text-sm text-fg-label">
          {t('signal.next', { label: upcoming.label })}
        </p>
      )}
      <p className="mt-auto text-xs text-fg-hint">{t('signal.note')}</p>
    </div>
  )
}

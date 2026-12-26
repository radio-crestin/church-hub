import { Pause, Pencil, Play, Square } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { CountdownDialog } from './CountdownDialog'
import { useCountdownControls } from '../hooks/useCountdownControls'
import { useSecondsLeft } from '../hooks/useSecondsLeft'
import type { ShownCountdown } from '../types'
import { describeAtZero } from '../utils/describeAtZero'
import { formatTimeLeft } from '../utils/formatTimeLeft'

const MINUTE = 60
const clock = (moment: number) => new Date(moment).toTimeString().slice(0, 5)

/**
 * The countdown on the screens, over the Control Room's preview: how long is
 * left and what comes at zero, and its pause, a minute more or less, its
 * settings and its stop.
 */
export function CountdownBar({ countdown }: { countdown: ShownCountdown }) {
  const { t } = useTranslation('countdown')
  const { change, stop } = useCountdownControls()
  const [isChanging, setIsChanging] = useState(false)
  const seconds = useSecondsLeft(countdown)
  const { config, itemId, pausedMs, ended } = countdown
  const isPaused = pausedMs !== null
  const pauseLabel = t(isPaused ? 'live.continue' : 'live.pause')

  return (
    <div
      data-testid="countdown-bar"
      className="mb-3 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-field px-3 py-2"
    >
      <span
        role="timer"
        data-testid="countdown-bar-time"
        className={`text-xl font-semibold tabular-nums ${isPaused ? 'text-fg-hint' : 'text-fg'}`}
      >
        {formatTimeLeft(seconds)}
      </span>
      {!ended && (
        <div className="min-w-0 flex-1 text-xs text-fg-hint">
          <p className="truncate font-medium text-fg-label">
            {isPaused
              ? t('live.paused')
              : t('live.until', { time: clock(countdown.endsAt) })}
          </p>
          <p className="truncate">{describeAtZero(config, t)}</p>
        </div>
      )}
      {/* On two lines rather than out of view, in a narrow window */}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
        {!ended && (
          <>
            <Button
              variant="raised"
              size="sm"
              onClick={() => change.mutate({ paused: !isPaused })}
              aria-label={pauseLabel}
              data-tooltip={pauseLabel}
              data-testid="countdown-pause"
            >
              {isPaused ? (
                <Play size={16} strokeWidth={1.5} />
              ) : (
                <Pause size={16} strokeWidth={1.5} />
              )}
              <span className="max-2xl:hidden">{pauseLabel}</span>
            </Button>
            <Button
              variant="raised"
              size="sm"
              // Less than none left would end it.
              disabled={seconds <= MINUTE}
              onClick={() => change.mutate({ addSeconds: -MINUTE })}
              aria-label={t('live.minusLabel')}
              data-testid="countdown-minus"
              className="whitespace-nowrap"
            >
              {t('live.minus')}
            </Button>
            <Button
              variant="raised"
              size="sm"
              onClick={() => change.mutate({ addSeconds: MINUTE })}
              aria-label={t('live.plusLabel')}
              data-testid="countdown-plus"
              className="whitespace-nowrap"
            >
              {t('live.plus')}
            </Button>
            <Button
              variant="raised"
              size="sm"
              onClick={() => setIsChanging(true)}
              aria-label={t('live.change')}
              data-tooltip={t('live.change')}
              data-testid="countdown-change"
            >
              <Pencil size={16} strokeWidth={1.5} />
              <span className="max-2xl:hidden">{t('live.change')}</span>
            </Button>
          </>
        )}
        <Button
          variant="raised"
          size="sm"
          onClick={() => stop.mutate()}
          disabled={stop.isPending}
          aria-label={t('live.stop')}
          data-tooltip={t('live.stop')}
          data-testid="countdown-stop"
          className="!text-danger"
        >
          <Square size={16} strokeWidth={1.5} />
          <span className="max-2xl:hidden">{t('live.stop')}</span>
        </Button>
      </div>
      {isChanging && !ended && (
        <CountdownDialog
          of={itemId === null ? 'screens' : 'itemOnScreens'}
          initial={config}
          isSaving={change.isPending}
          onSave={(next) =>
            change.mutate(
              { config: next },
              { onSuccess: () => setIsChanging(false) },
            )
          }
          onClose={() => setIsChanging(false)}
        />
      )}
    </div>
  )
}

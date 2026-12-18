import { Square, Volume2 } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import { MonitorLevel } from './MonitorLevel'
import type { MonitorPlayerState, MonitorStats } from '../types'

interface MonitorNowPlayingProps {
  state: MonitorPlayerState
  stats: MonitorStats | null
  volume: number
  onVolume: (volume: number) => void
  onStop: () => void
}

/**
 * The top of Monitor audio, like a console's phones section: what this
 * device hears, its level and clip light, the volume, the delay, and Stop.
 */
export function MonitorNowPlaying({
  state,
  stats,
  volume,
  onVolume,
  onStop,
}: MonitorNowPlayingProps) {
  const { t } = useTranslation('mixing')
  const playing = state.kind === 'playing' ? state : null
  return (
    <section
      data-testid="monitor-now"
      className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-3"
    >
      <div className="flex min-h-11 items-center gap-3">
        {/* Only what started or stopped is announced, never the stats that change twice a second. */}
        <div className="min-w-0 flex-1" aria-live="polite">
          {playing ? (
            <>
              <p className="text-xs text-fg-hint">{t('monitor.listening')}</p>
              <p
                className="truncate text-base font-semibold text-fg"
                data-testid="monitor-now-label"
              >
                {playing.label}
              </p>
            </>
          ) : (
            <p
              className={`text-sm ${state.kind === 'error' ? 'text-fg-body' : 'text-fg-hint'}`}
              role={state.kind === 'error' ? 'alert' : undefined}
              data-testid="monitor-now-status"
            >
              {state.kind === 'connecting'
                ? t('monitor.connecting')
                : state.kind === 'error'
                  ? t('monitor.failed', { message: state.message })
                  : t('monitor.idle')}
            </p>
          )}
        </div>
        {(playing || state.kind === 'connecting') && (
          <button
            type="button"
            onClick={onStop}
            aria-label={t('monitor.stopLabel', { name: playing?.label ?? '' })}
            data-testid="monitor-stop"
            className="flex h-11 shrink-0 items-center gap-2 rounded-lg bg-field px-4 text-sm font-medium text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
          >
            <Square aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
            {t('monitor.stop')}
          </button>
        )}
      </div>
      {playing && (
        <>
          <MonitorLevel
            peakDb={stats?.peakDb ?? Array(playing.channels).fill(-90)}
            clipped={stats?.clipped ?? false}
          />
          <label className="flex h-11 items-center gap-2">
            <Volume2
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4 shrink-0 text-fg-label"
            />
            <span className="sr-only">{t('monitor.volume')}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(event) => onVolume(Number(event.target.value))}
              data-testid="monitor-volume"
              style={{ '--fill': `${volume * 100}%` } as CSSProperties}
              className={VOLUME_RANGE}
            />
          </label>
          <p
            className="text-xs tabular-nums text-fg-hint"
            data-testid="monitor-stats"
          >
            {stats
              ? `${t('monitor.delay', { ms: stats.bufferMs })} · ${t('monitor.dropouts', { count: stats.dropouts })}`
              : t('monitor.connecting')}
          </p>
        </>
      )}
    </section>
  )
}

/**
 * A 44px-tall range drawn from the tokens (a native track stays white in dark
 * mode): a thin track filled up to `--fill`, a primary thumb.
 */
const VOLUME_RANGE = [
  'h-11 min-w-0 flex-1 cursor-pointer appearance-none bg-transparent focus:outline-none focus-visible:ring-1 focus-visible:ring-focus rounded-md',
  '[&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-full',
  '[&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,var(--color-primary)_var(--fill),var(--color-field)_var(--fill))]',
  '[&::-webkit-slider-thumb]:-mt-[5px] [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary',
  '[&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-field',
  '[&::-moz-range-progress]:h-1.5 [&::-moz-range-progress]:rounded-full [&::-moz-range-progress]:bg-primary',
  '[&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-primary',
].join(' ')

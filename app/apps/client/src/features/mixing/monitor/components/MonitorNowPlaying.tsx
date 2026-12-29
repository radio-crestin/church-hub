import { Play, Square, Volume2 } from 'lucide-react'
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MonitorLevel } from './MonitorLevel'
import { usePlayingMixerId } from '../../mixers/virtual/hooks/usePlayingMixerId'
import { useVirtualMixerName } from '../../mixers/virtual/hooks/useVirtualMixerName'
import type { MonitorPlayerControls } from '../hooks/useMonitorPlayer'
import { useSilentMix } from '../hooks/useSilentMix'
import type { MonitorStats } from '../types'

/** The codes with a text of their own under `monitor.player.*`; any other reads as "the stream stopped". */
const CODES = new Set([
  'noServer',
  'stopped',
  'cantPlay',
  'refused',
  'socketRefused',
  'noConsole',
  'consoleChanged',
  'noSoloLoop',
  'soloNotOnUsb',
  'noMix',
  'notOnUsb',
  'mixOff',
  'noAudioDevice',
  'channelNotOnCard',
  'cardNotOpened',
  'noPart',
  'audioProcess',
  'usbLost',
  'released',
  'lost',
])

const codeKey = (code: string) =>
  `monitor.player.${CODES.has(code) ? code : 'stopped'}`

/**
 * The top of Monitor audio, like a console's phones section: what this
 * device hears, its level and clip light, the volume, the delay, and Stop;
 * "Reconnecting…" while the stream comes back, a button to resume what the
 * browser or the device holds back, and a word when the mix is silent. Why
 * nothing is heard is brought into view when it was scrolled away. Only this
 * re-renders with the stats, twice a second.
 */
export function MonitorNowPlaying({
  player,
  idleText,
}: {
  player: MonitorPlayerControls
  /** What to do to hear something, where it is shown while nothing plays. */
  idleText?: string
}) {
  const { t } = useTranslation('mixing')
  const { state, suspended, volume, subscribeStats } = player
  const [stats, setStats] = useState<MonitorStats | null>(null)
  useEffect(() => subscribeStats(setStats), [subscribeStats])
  const silent = useSilentMix(player)
  const playing = state.kind === 'playing' ? state : null
  const virtualName = useVirtualMixerName(usePlayingMixerId())
  const name =
    playing?.mixKey === 'broadcast'
      ? (virtualName ?? t('monitor.virtualMixer'))
      : playing?.label
  const notHeard =
    state.kind === 'error' ||
    (player.listening !== null && suspended) ||
    (playing !== null && silent)
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    if (notHeard) card.current?.scrollIntoView({ block: 'nearest' })
  }, [notHeard])
  return (
    <section
      ref={card}
      data-testid="monitor-now"
      className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-3"
    >
      <div className="flex min-h-11 items-center gap-3">
        {/* Only what started or stopped is announced, never the stats that change twice a second. */}
        <div className="min-w-0 flex-1" aria-live="polite">
          {playing ? (
            <>
              <p className="text-xs text-fg-hint">
                {t(suspended ? 'monitor.paused' : 'monitor.listening')}
              </p>
              <p
                className="truncate text-base font-semibold text-fg"
                data-testid="monitor-now-label"
              >
                {name}
              </p>
            </>
          ) : (
            <>
              <p
                className={`text-sm ${state.kind === 'error' ? 'text-fg-body' : 'text-fg-hint'}`}
                role={state.kind === 'error' ? 'alert' : undefined}
                data-testid="monitor-now-status"
              >
                {state.kind === 'connecting'
                  ? t('monitor.connecting')
                  : state.kind === 'reconnecting'
                    ? t('monitor.player.reconnecting')
                    : state.kind === 'error'
                      ? t(codeKey(state.code))
                      : idleText}
              </p>
              {state.kind === 'reconnecting' && state.code && (
                <p className="text-xs text-fg-hint">{t(codeKey(state.code))}</p>
              )}
            </>
          )}
        </div>
        {player.listening && (
          <button
            type="button"
            onClick={player.stop}
            aria-label={playing ? t('monitor.stopLabel', { name }) : undefined}
            data-testid="monitor-stop"
            className="flex h-11 shrink-0 items-center gap-2 rounded-lg bg-field px-4 text-sm font-medium text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
          >
            <Square aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
            {t('monitor.stop')}
          </button>
        )}
      </div>
      {player.listening && suspended && (
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-fg-body" role="status">
            {t('monitor.player.resumeHint')}
          </p>
          <button
            type="button"
            onClick={player.resume}
            data-testid="monitor-resume"
            className="flex h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-focus focus-visible:ring-offset-1"
          >
            <Play aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
            {t('monitor.player.tapToResume')}
          </button>
        </div>
      )}
      {playing && silent && !suspended && (
        <p
          role="status"
          data-testid="monitor-silent"
          className="text-sm text-warning"
        >
          {t('monitor.silent')}
        </p>
      )}
      {playing && !suspended && (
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
              onChange={(event) => player.setVolume(Number(event.target.value))}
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
              ? `${t('monitor.delay', { ms: stats.delayMs })} · ${t('monitor.dropouts', { count: stats.dropouts })}`
              : t('monitor.connecting')}
          </p>
          {!silent && (
            <p className="text-xs text-fg-hint">{t('monitor.nothingHeard')}</p>
          )}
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

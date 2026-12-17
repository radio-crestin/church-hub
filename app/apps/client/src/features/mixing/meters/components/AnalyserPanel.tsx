import { useTranslation } from 'react-i18next'

import { usePersistedChoice } from '~/hooks/usePersistedChoice'
import { RtaSpectrum } from './RtaSpectrum'
import { SPECTROGRAM_SECONDS, Spectrogram } from './Spectrogram'
import { useInfo } from '../../hooks/useInfoLine'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { allStrips } from '../../utils/allStrips'
import { useMeterStrip } from '../context/MeterStripContext'
import { useMeterWatch } from '../hooks/useMeterWatch'
import { useRtaSource } from '../hooks/useRtaSource'
import { frequencyPosition } from '../utils/rtaScale'

const RTA = ['rta'] as const
const VIEWS = ['spectrum', 'spectrogram'] as const
type AnalyserView = (typeof VIEWS)[number]

const LABELS: [number, string][] = [
  [100, '100'],
  [1000, '1k'],
  [10000, '10k'],
]

/**
 * The live analyser as a device at the end of the Detail chain: the spectrum
 * now, or the spectrogram (the last 16 seconds, newest on the right), both
 * in `meter` green on the EQ curve's frequency axis.
 */
export function AnalyserPanel() {
  const { t } = useTranslation('mixing')
  const { mix } = useMixingConsole()
  useMeterWatch(RTA, useMeterStrip())
  const source = useRtaSource()
  const [view, setView] = usePersistedChoice<AnalyserView>(
    'mixing-analyser-view',
    VIEWS,
    'spectrum',
  )
  const sourceName =
    source && mix
      ? allStrips(mix).find((strip) => strip.id === source)?.name || source
      : null
  const caption =
    source === undefined
      ? t('analyser.waiting')
      : source === null
        ? t('analyser.consoleSource')
        : t('analyser.source', { name: sourceName })
  const info = useInfo(
    view === 'spectrum'
      ? t('analyser.info')
      : t('analyser.spectrogramInfo', { seconds: SPECTROGRAM_SECONDS }),
  )

  return (
    <section
      aria-label={t('analyser.title')}
      data-testid="mixing-analyser"
      data-view={view}
      className="flex max-h-full shrink-0 snap-start flex-col rounded-xl border border-line bg-panel max-sm:w-full"
    >
      <header className="flex min-h-10 shrink-0 items-center gap-2 py-1 pl-3 pr-1">
        <h3 className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
          {t('analyser.title')}
        </h3>
        <div
          role="group"
          aria-label={t('analyser.view')}
          className="flex shrink-0 gap-0.5 rounded-lg bg-field p-0.5"
        >
          {VIEWS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === view}
              onClick={() => setView(option)}
              data-testid={`mixing-analyser-${option}`}
              className={`h-7 rounded-md px-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus [@media(pointer:coarse)]:h-11 ${
                option === view
                  ? 'bg-selected text-fg'
                  : 'text-fg-label hover:text-fg'
              }`}
            >
              {t(`analyser.${option}`)}
            </button>
          ))}
        </div>
      </header>
      <div className="flex w-full flex-col gap-1 px-3 pb-3 sm:w-80">
        {view === 'spectrum' ? (
          <>
            <div {...info} className="overflow-hidden rounded-lg bg-field">
              <RtaSpectrum
                variant="analyser"
                testId="mixing-analyser-canvas"
                className="aspect-[320/132] w-full"
              />
            </div>
            <div className="relative h-4 text-xs tabular-nums text-fg-hint">
              {LABELS.map(([f, label]) => (
                <span
                  key={f}
                  className="absolute -translate-x-1/2"
                  style={{ left: `${frequencyPosition(f) * 100}%` }}
                >
                  {label}
                </span>
              ))}
            </div>
          </>
        ) : (
          <>
            {/* Time runs across, newest on the right; frequency runs up. */}
            <div className="flex gap-1">
              <div className="relative w-7 shrink-0 text-right text-xs tabular-nums text-fg-hint">
                {LABELS.map(([f, label]) => (
                  <span
                    key={f}
                    className="absolute right-0 translate-y-1/2"
                    style={{ bottom: `${frequencyPosition(f) * 100}%` }}
                  >
                    {label}
                  </span>
                ))}
              </div>
              <div
                {...info}
                className="min-w-0 flex-1 overflow-hidden rounded-lg bg-field"
              >
                <Spectrogram
                  testId="mixing-analyser-canvas"
                  className="aspect-[290/132] w-full"
                />
              </div>
            </div>
            <div className="flex h-4 justify-between pl-8 text-xs tabular-nums text-fg-hint">
              <span>
                {t('analyser.past', { seconds: SPECTROGRAM_SECONDS })}
              </span>
              <span>{t('analyser.now')}</span>
            </div>
          </>
        )}
        <p
          data-testid="mixing-analyser-source"
          className="truncate text-xs text-fg-label"
        >
          {caption}
        </p>
      </div>
    </section>
  )
}

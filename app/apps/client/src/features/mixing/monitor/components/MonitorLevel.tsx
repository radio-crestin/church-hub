import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { HOT_DB, meterPosition } from '../../meters/utils/meterScale'

/** One channel's bar: `meter` green, `meter-hot` amber in its top 6 dB. */
function LevelBar({ db }: { db: number }) {
  const level = meterPosition(db) * 100
  const hot = meterPosition(HOT_DB) * 100
  return (
    <div className="relative h-2 overflow-hidden rounded-full bg-field shadow-[inset_0_0_0_1px_var(--color-line)]">
      <div
        className="absolute inset-y-0 left-0 bg-meter"
        style={{ width: `${Math.min(level, hot)}%` }}
      />
      {level > hot && (
        <div
          className="absolute inset-y-0 bg-meter-hot"
          style={{ left: `${hot}%`, width: `${level - hot}%` }}
        />
      )}
    </div>
  )
}

interface MonitorLevelProps {
  /** Peak per channel, dBFS: one bar for a bus, two for Main L/R. */
  peakDb: number[]
  clipped: boolean
}

/**
 * What this device hears, like a console's meter: a bar per channel and a
 * clip light that stays red once the stream reached full scale, until tapped.
 */
export function MonitorLevel({ peakDb, clipped }: MonitorLevelProps) {
  const { t } = useTranslation('mixing')
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (clipped) setHeld(true)
  }, [clipped])
  return (
    <div data-testid="monitor-level" className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-xs text-fg-hint">
        {t('monitor.level')}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {peakDb.map((db, i) => (
          <LevelBar key={i} db={db} />
        ))}
      </div>
      <button
        type="button"
        aria-label={t('monitor.clipLabel')}
        title={t('monitor.clipLabel')}
        aria-pressed={held}
        onClick={() => setHeld(false)}
        data-testid="monitor-clip"
        className="-m-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-md focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
      >
        <span
          className={`h-2.5 w-2.5 rounded-full ${held ? 'bg-clip' : 'bg-field shadow-[inset_0_0_0_1px_var(--color-line-strong)]'}`}
        />
      </button>
    </div>
  )
}

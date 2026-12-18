import { useTranslation } from 'react-i18next'

import { HOT_DB, meterPosition } from '../../meters/utils/meterScale'

/**
 * The mic's channel as the sound desk hears it, while a check listens: a
 * console-style bar, `meter` green, `meter-hot` amber in its top 6 dB.
 */
export function SignalLevel({ db }: { db: number }) {
  const { t } = useTranslation('mixing')
  const level = meterPosition(db) * 100
  const hot = meterPosition(HOT_DB) * 100
  return (
    <div data-testid="signal-level" className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-xs text-fg-hint">
        <span>{t('signal.level')}</span>
        <span className="tabular-nums" data-testid="signal-level-db">
          {t('signal.levelValue', { db: Math.round(db) })}
        </span>
      </div>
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
    </div>
  )
}

import { useTranslation } from 'react-i18next'

interface GainBarProps {
  /** What is raised: "The mix's fader". */
  label: string
  /** Where the run began; unknown for one started elsewhere. */
  startDb: number | undefined
  nowDb: number
  maxDb: number
}

/** The gain now against where it began and its limit, as a quiet horizontal bar. */
export function GainBar({ label, startDb, nowDb, maxDb }: GainBarProps) {
  const { t } = useTranslation('mixing')
  const low = Math.min(startDb ?? maxDb - 12, nowDb)
  const high = Math.max(maxDb, nowDb)
  const at = (db: number) => ((db - low) / (high - low || 1)) * 100
  const from = at(Math.min(startDb ?? low, nowDb))
  const db = (value: number) => t('rooms.ringout.db', { db: value })

  return (
    <div className="flex flex-col gap-1.5" data-testid="room-ringout-gain">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="min-w-0 text-fg-label">{label}</span>
        <span
          className="font-medium text-fg tabular-nums"
          data-testid="room-ringout-gain-now"
        >
          {db(nowDb)}
        </span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={low}
        aria-valuemax={high}
        aria-valuenow={nowDb}
        aria-valuetext={db(nowDb)}
        className="relative h-2 rounded-full bg-field"
      >
        <div
          className="absolute inset-y-0 rounded-full bg-fg-label"
          style={{ left: `${from}%`, width: `${at(nowDb) - from}%` }}
        />
        <div
          className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-fg"
          style={{ left: `${at(maxDb)}%` }}
        />
      </div>
      <div className="flex justify-between gap-2 text-xs text-fg-hint tabular-nums">
        <span>
          {startDb === undefined
            ? ''
            : t('rooms.ringout.listening.from', { db: db(startDb) })}
        </span>
        <span>{t('rooms.ringout.listening.limit', { db: db(maxDb) })}</span>
      </div>
    </div>
  )
}

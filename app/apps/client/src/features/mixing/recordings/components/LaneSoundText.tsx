import { useTranslation } from 'react-i18next'

import { loudnessOf } from '../utils/loudnessOf'

/** Why a lane draws no waveform: its file can't be read, it is silent or very quiet. Nothing for one that shows. */
export function LaneSoundText({ peaks }: { peaks: number[] }) {
  const { t } = useTranslation('mixing')
  const loudness = loudnessOf(peaks)
  if (loudness.kind === 'heard') return null
  return (
    <span
      data-testid="mixing-recordings-lane-sound"
      className={`pointer-events-none absolute bottom-1 left-2 max-w-[calc(100%-1rem)] truncate rounded-sm bg-field px-1 text-xs md:top-1/2 md:bottom-auto md:-translate-y-1/2 ${
        loudness.kind === 'unreadable' ? 'text-warning' : 'text-fg-hint'
      }`}
    >
      {t(`recordings.lane.${loudness.kind}`, {
        db: loudness.kind === 'quiet' ? Math.abs(loudness.db) : undefined,
      })}
    </span>
  )
}

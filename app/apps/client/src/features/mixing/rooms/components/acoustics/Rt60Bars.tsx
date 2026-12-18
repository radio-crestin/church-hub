import { useTranslation } from 'react-i18next'

import { formatHz } from '../../acoustics/formatHz'

interface Rt60BarsProps {
  /** Reverberation time in seconds per octave band. */
  bands: { freqHz: number; seconds: number }[]
  /** What suits this room's size, mid bands. */
  targetSeconds: number | null
}

const LONGEST = 3

/** How long each octave rings (RT60), as bars on one scale. */
export function Rt60Bars({ bands, targetSeconds }: Rt60BarsProps) {
  const { t, i18n } = useTranslation('mixing')
  return (
    <section className="flex flex-col gap-2" data-testid="room-rt60">
      <h3 className="text-sm font-semibold text-fg">
        {t('rooms.acoustics.rt60')}
      </h3>
      <ul className="flex flex-col gap-1.5">
        {bands.map((band) => (
          <li
            key={band.freqHz}
            className="flex items-center gap-2 text-xs tabular-nums"
          >
            <span className="w-10 shrink-0 text-fg-hint">
              {formatHz(band.freqHz, i18n.language, true)}
            </span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-field">
              <span
                className="block h-full rounded-full bg-fg-label"
                style={{
                  width: `${Math.min(100, (band.seconds / LONGEST) * 100)}%`,
                }}
              />
            </span>
            <span className="w-10 shrink-0 text-right text-fg">
              {t('rooms.acoustics.seconds', { n: band.seconds.toFixed(1) })}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-fg-hint">
        {targetSeconds === null
          ? t('rooms.acoustics.rt60Hint')
          : t('rooms.acoustics.rt60Target', { n: targetSeconds.toFixed(1) })}
      </p>
    </section>
  )
}

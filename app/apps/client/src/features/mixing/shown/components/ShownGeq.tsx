import { useTranslation } from 'react-i18next'

import { BandFace } from '../../routing-fx/effects/BandFace'
import { formatParamNumber } from '../../utils/formatParamNumber'
import { linearScale } from '../../utils/valueScale'
import { GEQ_BAND_NAMES } from '../utils/geqBandNames'

interface ShownGeqProps {
  /** Each band's gain, dB, low to high. */
  bands: number[]
  before?: number[]
  /** Each band's name under it; the 31 bands' by default. */
  names?: string[]
}

/** A graphic EQ's range, ±15 dB. */
const SCALE = linearScale(-15, 15, 1)
const ZERO = SCALE.toPosition(0)

/** A graphic EQ as a picture: its faders side by side, where a band moved its old cap dashed; scrolls sideways on a phone. */
export function ShownGeq({
  bands,
  before,
  names = GEQ_BAND_NAMES,
}: ShownGeqProps) {
  const { t } = useTranslation('mixing')
  return (
    <div
      className="scrollbar-thin -mx-1 overflow-x-auto px-1 pb-1"
      data-testid="shown-geq"
    >
      <ul className="flex w-max gap-0.5">
        {bands.map((db, index) => {
          const name = names[index] ?? String(index + 1)
          const was = before?.[index]
          return (
            <li
              key={name}
              data-testid="shown-geq-band"
              data-changed={was !== undefined && was !== db}
              aria-label={t('shown.band', {
                band: name,
                value: formatParamNumber(db, 'dB'),
              })}
              className="flex w-7 shrink-0 flex-col items-center gap-1"
            >
              <div className="relative h-32 w-6">
                <BandFace
                  position={SCALE.toPosition(db)}
                  zero={ZERO}
                  from={was === undefined ? undefined : SCALE.toPosition(was)}
                />
              </div>
              <span
                aria-hidden="true"
                className="text-[11px] leading-none text-fg-hint tabular-nums"
              >
                {name}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

import { useTranslation } from 'react-i18next'

import { GeqBand } from './GeqBand'
import type { ParamWrite } from './paramWrite'
import type { MixParamInfo } from '../../types'

interface GeqEditorProps {
  /** The mix's `geq/<band>` parameters, lowest band first. */
  bands: MixParamInfo[]
  disabled?: boolean
  onWrite: ParamWrite
}

/** "1k25" → "1.25k": a band's frequency as it is written under its fader. */
const shortOf = (param: string) =>
  (param.split('/')[1] ?? '').replace(/^(\d+)k(\d+)$/, '$1.$2k')

/**
 * The 31-band graphic EQ of a bus or the main mix (GEQ or TEQ mode), a fader
 * per third of an octave from 20 Hz to 20 kHz, ±15 dB. Scrolls sideways when
 * it doesn't fit (a phone).
 */
export function GeqEditor({ bands, disabled, onWrite }: GeqEditorProps) {
  const { t } = useTranslation('mixing')
  return (
    <div
      role="group"
      aria-label={t('detail.geq.label')}
      data-testid="mixing-geq"
      className="flex gap-0.5 overflow-x-auto px-2 pb-1 scrollbar-thin"
    >
      {bands.map((info, index) => (
        <GeqBand
          key={info.address}
          info={info}
          short={shortOf(info.param)}
          labelled={index % 3 === 0}
          disabled={disabled}
          onWrite={onWrite}
        />
      ))}
    </div>
  )
}

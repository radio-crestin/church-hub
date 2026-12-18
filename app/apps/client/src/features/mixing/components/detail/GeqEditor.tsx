import { useTranslation } from 'react-i18next'

import type { ParamWrite } from './paramWrite'
import { GraphicEqBands } from '../../routing-fx/effects/GraphicEqBands'
import type { MixParamInfo } from '../../types'
import { geqBandName } from '../../utils/geqBandName'

interface GeqEditorProps {
  /** The mix's `geq/<band>` parameters, lowest band first. */
  bands: MixParamInfo[]
  disabled?: boolean
  onWrite: ParamWrite
}

/** "1k25" → "1.25k": a band's frequency as it is written under its fader. */
const shortOf = (info: MixParamInfo) => geqBandName(info.param)

/**
 * The 31-band graphic EQ of a bus or the main mix (GEQ or TEQ mode), a fader
 * per third of an octave from 20 Hz to 20 kHz, ±15 dB: the same bands as a
 * graphic EQ effect's.
 */
export function GeqEditor({ bands, disabled, onWrite }: GeqEditorProps) {
  const { t } = useTranslation('mixing')
  return (
    <div
      role="group"
      aria-label={t('detail.geq.label')}
      data-testid="mixing-geq"
    >
      <GraphicEqBands
        bands={bands}
        bandLabel={shortOf}
        disabled={disabled}
        onWrite={onWrite}
      />
    </div>
  )
}

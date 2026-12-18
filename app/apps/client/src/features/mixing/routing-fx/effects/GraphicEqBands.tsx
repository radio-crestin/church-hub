import { BandSlider } from './BandSlider'
import { fxParamName } from './fxParamName'
import type { ParamWrite } from '../../components/detail/paramWrite'
import { paramTestId } from '../../components/detail/paramWrite'
import type { MixParamInfo } from '../../types'
import { mixTargetKey } from '../../utils/mixValueKey'
import { scaleFor } from '../../utils/valueScale'

interface GraphicEqBandsProps {
  /** The bands, low to high, each a dB parameter. */
  bands: MixParamInfo[]
  /** A band's frequency as shown under it; the parameter's description by default. */
  bandLabel?: (info: MixParamInfo) => string
  disabled?: boolean
  onWrite: ParamWrite
}

/** A graphic EQ's bands side by side as faders, scrolling sideways where they don't fit (a phone). */
export function GraphicEqBands({
  bands,
  bandLabel = (info) => fxParamName(info.description),
  disabled,
  onWrite,
}: GraphicEqBandsProps) {
  return (
    <div className="scrollbar-thin -mx-1 overflow-x-auto px-1 pb-1">
      <div className="flex w-max gap-0.5">
        {bands.map((info) => (
          <BandSlider
            key={info.address}
            value={typeof info.value === 'number' ? info.value : 0}
            scale={scaleFor(info.type)}
            label={bandLabel(info)}
            disabled={disabled || info.readonly}
            onChange={(value, end) => onWrite(info, value, end)}
            testId={paramTestId(info, mixTargetKey(info.target))}
          />
        ))}
      </div>
    </div>
  )
}

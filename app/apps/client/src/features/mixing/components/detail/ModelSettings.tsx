import type { ParamWrite } from './paramWrite'
import { FxSettings } from '../../routing-fx/effects/FxSettings'
import type { MixParamInfo } from '../../types'

interface ModelSettingsProps {
  params: MixParamInfo[]
  disabled?: boolean
  onWrite: ParamWrite
}

/**
 * The controls of the model a gate, an EQ or a compressor holds on a mixer
 * that swaps them (a WING): each named and scaled by that model.
 */
export function ModelSettings({
  params,
  disabled,
  onWrite,
}: ModelSettingsProps) {
  return (
    <div className="w-full sm:w-72" data-testid="mixing-model-settings">
      <FxSettings
        params={params}
        graphicEq={false}
        disabled={disabled}
        onWrite={onWrite}
      />
    </div>
  )
}

import { useTranslation } from 'react-i18next'

import { FxChoice } from './FxChoice'
import { fxParamName } from './fxParamName'
import { eqSides } from './fxSettingsLayout'
import { GraphicEqBands } from './GraphicEqBands'
import { ParamKnob } from '../../components/detail/ParamKnob'
import type { ParamWrite } from '../../components/detail/paramWrite'
import type { MixParamInfo } from '../../types'

interface FxSettingsProps {
  /** The effect's parameters (`par/NN`), named and scaled by the effect. */
  params: MixParamInfo[]
  graphicEq: boolean
  disabled?: boolean
  onWrite: ParamWrite
}

/** One effect setting: a knob for a number, a list or a toggle for a choice. */
function FxSetting({
  info,
  disabled,
  onWrite,
}: {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
}) {
  if (info.type.kind === 'enum') {
    return <FxChoice info={info} disabled={disabled} onWrite={onWrite} />
  }
  return (
    <ParamKnob
      info={info}
      disabled={disabled}
      onWrite={onWrite}
      label={fxParamName(info.description)}
    />
  )
}

/** Every setting of the effect a slot holds: a graphic EQ's bands as faders, the rest as knobs and choices. */
export function FxSettings({
  params,
  graphicEq,
  disabled,
  onWrite,
}: FxSettingsProps) {
  const { t } = useTranslation('mixing')
  if (params.length === 0) {
    return (
      <p className="text-sm text-fg-hint" data-testid="mixing-fx-unknown">
        {t('routingFx.effects.unknownSettings')}
      </p>
    )
  }
  if (graphicEq) {
    return (
      <div className="flex flex-col gap-3">
        {eqSides(params).map(({ side, bands, level }) => (
          <div key={side} className="flex flex-col gap-2">
            {side && (
              <span className="text-xs font-medium text-fg-label">
                {t('routingFx.effects.side', { side })}
              </span>
            )}
            <div className="flex items-end gap-3">
              <div className="min-w-0 flex-1">
                <GraphicEqBands
                  bands={bands}
                  disabled={disabled}
                  onWrite={onWrite}
                />
              </div>
              {level && (
                <FxSetting info={level} disabled={disabled} onWrite={onWrite} />
              )}
            </div>
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-x-1 gap-y-3">
      {params.map((info) => (
        <FxSetting
          key={info.address}
          info={info}
          disabled={disabled}
          onWrite={onWrite}
        />
      ))}
    </div>
  )
}

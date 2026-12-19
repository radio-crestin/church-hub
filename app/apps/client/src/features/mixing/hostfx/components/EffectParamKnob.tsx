import { Knob } from '../../components/controls/Knob'
import type { EffectParamInfo } from '../types'
import { paramDefault } from '../utils/paramDefault'
import { paramScale } from '../utils/paramScale'
import { paramValueText } from '../utils/paramValueText'

interface EffectParamKnobProps {
  param: EffectParamInfo
  /** Its value now; unset parameters sit at their default. */
  value: number | undefined
  /** The effect's name, for the info line and screen readers: "Plate". */
  effectName: string
  disabled: boolean
  /** The gesture's last value: one change per drag, typed value or key hold. */
  onSet: (value: number) => void
  testId: string
}

/** A built-in effect's parameter as the shared knob: drag, type a value, double-click for its default. */
export function EffectParamKnob({
  param,
  value,
  effectName,
  disabled,
  onSet,
  testId,
}: EffectParamKnobProps) {
  const defaultValue = paramDefault(param)
  return (
    <Knob
      value={value ?? defaultValue}
      scale={paramScale(param)}
      defaultValue={defaultValue}
      format={(v) => paramValueText(param, v)}
      unit={param.choices?.length ? null : param.unit || null}
      label={param.name}
      ariaLabel={`${effectName} ${param.name}`}
      info={param.help ? `${param.name}: ${param.help}` : param.name}
      disabled={disabled}
      onChange={(next, end) => {
        if (end) onSet(next)
      }}
      testId={testId}
    />
  )
}

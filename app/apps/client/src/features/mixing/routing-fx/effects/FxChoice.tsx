import { useId } from 'react'

import { FxToggle } from './FxToggle'
import { fxParamName } from './fxParamName'
import type { ParamWrite } from '../../components/detail/paramWrite'
import { paramTestId } from '../../components/detail/paramWrite'
import type { MixParamInfo } from '../../types'
import { mixTargetKey } from '../../utils/mixValueKey'

interface FxChoiceProps {
  info: MixParamInfo
  disabled?: boolean
  onWrite: ParamWrite
}

/**
 * An effect setting that is a choice (a delay's note value, a filter's
 * type): read as its word, written as its index, which is how the console
 * takes it. OFF/ON is a toggle button.
 */
export function FxChoice({ info, disabled, onWrite }: FxChoiceProps) {
  const id = useId()
  const values = info.type.kind === 'enum' ? info.type.values : []
  // Just written, it holds the index until the console's answer comes back.
  const word =
    typeof info.value === 'number' ? values[info.value] : String(info.value)
  const name = fxParamName(info.description)
  const testId = paramTestId(info, mixTargetKey(info.target))
  const off = disabled || info.readonly

  if (values.length === 2 && values[0] === 'OFF' && values[1] === 'ON') {
    const isOn = word === 'ON'
    return (
      <FxToggle
        name={name}
        isOn={isOn}
        disabled={off}
        onToggle={() => onWrite(info, isOn ? 0 : 1)}
        testId={testId}
      />
    )
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="truncate text-xs text-fg-label">
        {name}
      </label>
      <select
        id={id}
        value={word ?? ''}
        disabled={off}
        onChange={(event) => onWrite(info, values.indexOf(event.target.value))}
        data-testid={testId}
        className="h-8 w-full min-w-0 rounded-lg bg-field px-2 text-base text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:cursor-not-allowed disabled:text-fg-hint md:text-sm [@media(pointer:coarse)]:h-11"
      >
        {word === undefined && <option value="">—</option>}
        {values.map((choice) => (
          <option key={choice} value={choice}>
            {choice}
          </option>
        ))}
      </select>
    </div>
  )
}

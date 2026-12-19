import { BeforeAfterText } from './BeforeAfterText'
import { KnobFace } from '../../components/controls/KnobFace'
import { formatParamNumber } from '../../utils/formatParamNumber'
import type { KnobPicture } from '../types'

interface ShownKnobsProps {
  knobs: KnobPicture[]
}

/** Knobs drawn as the mixer's, each with the arc it turned through and its value before → after. */
export function ShownKnobs({ knobs }: ShownKnobsProps) {
  return (
    <ul className="flex flex-wrap gap-x-2 gap-y-3">
      {knobs.map((knob) => {
        const changed = knob.before !== undefined && knob.before !== knob.value
        return (
          <li
            key={knob.name}
            data-testid="shown-knob"
            data-value={knob.value}
            data-before={knob.before}
            className="flex w-24 flex-col items-center gap-1"
          >
            <KnobFace
              position={knob.scale.toPosition(knob.value)}
              from={
                changed ? knob.scale.toPosition(knob.before ?? 0) : undefined
              }
              className="h-10 w-10"
            />
            <p className="w-full truncate text-center text-xs text-fg-label">
              {knob.name}
            </p>
            <p className="text-center text-xs tabular-nums text-fg">
              <BeforeAfterText
                after={formatParamNumber(knob.value, knob.unit)}
                before={
                  changed
                    ? formatParamNumber(knob.before ?? 0, knob.unit)
                    : undefined
                }
              />
            </p>
          </li>
        )
      })}
    </ul>
  )
}

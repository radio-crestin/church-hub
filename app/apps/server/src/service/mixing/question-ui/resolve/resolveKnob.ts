import type { z } from 'zod'

import { paramsOf } from './paramsOf'
import { stripNameOf } from './stripNameOf'
import { MixingInputError } from '../../console/mixingErrors'
import type { MixParamInfo } from '../../console/readTargetParams'
import type { knobSchema } from '../schemas/knob'
import type { ShownKnob, ShownKnobUi } from '../types'

type KnobInput = z.infer<typeof knobSchema>['knobs'][number]

/** A parameter's range and law, as its console control turns. */
function rangeOf(info: MixParamInfo): Pick<ShownKnob, 'min' | 'max' | 'scale'> {
  const type = info.type
  switch (type.kind) {
    case 'level':
      return { min: -90, max: 10, scale: 'fader' }
    case 'logf':
      return {
        min: Math.min(type.min, type.max),
        max: Math.max(type.min, type.max),
        scale: 'log',
      }
    case 'linf':
    case 'int':
      return { min: type.min, max: type.max, scale: 'linear' }
    default:
      throw new MixingInputError(
        `${info.param} isn't a number a knob turns (it is a ${type.kind})`,
      )
  }
}

function knobOf(
  knob: KnobInput,
  info: MixParamInfo | undefined,
  of: string,
): ShownKnob {
  if (!info || typeof info.value !== 'number') {
    throw new MixingInputError(`${of} has no number ${knob.param}`)
  }
  const range = rangeOf(info)
  const value = knob.value ?? info.value
  return {
    ...(knob.label && { label: knob.label }),
    param: info.param,
    value,
    ...(knob.value !== undefined && { before: knob.before ?? info.value }),
    ...range,
    ...(info.unit && { unit: info.unit }),
  }
}

/** Knobs; with `of`, each param's value now: shown as it is, or as the before of the agent's value. */
export async function resolveKnob(
  ui: z.infer<typeof knobSchema>,
): Promise<ShownKnobUi> {
  const { of, label, knobs } = ui
  if (!of) {
    return {
      type: 'knob',
      ...(label && { label }),
      // The schema's refine makes sure each has its label, value and range.
      knobs: knobs.map((knob) => ({
        label: knob.label,
        value: knob.value ?? 0,
        ...(knob.before !== undefined && { before: knob.before }),
        min: knob.min ?? 0,
        max: knob.max ?? 1,
        ...(knob.unit && { unit: knob.unit }),
        scale: knob.scale,
      })),
    }
  }
  const params = await paramsOf(of)
  const name = label ?? stripNameOf(of)
  return {
    type: 'knob',
    ...(name && { label: name }),
    knobs: knobs.map((knob) => knobOf(knob, params.get(knob.param ?? ''), of)),
  }
}

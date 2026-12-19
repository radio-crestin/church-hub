import type { ParamDesc } from './types'
import { round } from '../effects/round'

/** A plug-in parameter as an agent or a page reads it. */
export function describeParam(p: ParamDesc) {
  return {
    id: p.id,
    name: p.name,
    ...(p.group && { group: p.group }),
    unit: p.unit,
    min: round(p.min, 4),
    max: round(p.max, 4),
    default: round(p.default, 4),
    value: round(p.value, 4),
    text: p.text,
    ...(p.choices?.length
      ? { choices: p.choices }
      : p.steps > 0
        ? { steps: p.steps }
        : {}),
    ...(p.readOnly && { readOnly: true }),
    ...(p.bypass && { bypass: true }),
  }
}

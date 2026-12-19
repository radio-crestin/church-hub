import { paramText } from './paramText'
import { round } from './round'
import type { BuiltInEffect } from '../catalog/types'

/** A built-in effect's parameters with their values now, in the shape installed plug-ins' have, so one tool lists both. */
export function builtInParams(
  effect: BuiltInEffect,
  values: Record<string, number>,
  filter?: string,
) {
  const wanted = filter?.toLowerCase() ?? ''
  return effect.params
    .filter(
      (p) =>
        !p.meter &&
        (!wanted ||
          p.name.toLowerCase().includes(wanted) ||
          p.id.toLowerCase().includes(wanted)),
    )
    .map((p) => {
      const value = values[p.id] ?? p.default
      const shown = paramText(p, value)
      return {
        id: p.id,
        name: p.name,
        unit: p.unit,
        min: round(p.min, 4),
        max: round(p.max, 4),
        default: round(p.default, 4),
        value: round(value, 4),
        text:
          typeof shown === 'string'
            ? shown
            : `${shown}${p.unit ? ` ${p.unit}` : ''}`,
        ...(p.choices?.length && { choices: p.choices }),
        ...(p.help && { help: p.help }),
      }
    })
}

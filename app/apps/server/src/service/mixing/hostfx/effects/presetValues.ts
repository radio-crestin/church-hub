import { MixingInputError } from '../../console/mixingErrors'
import type { BuiltInEffect } from '../catalog/types'

/** Every parameter's value under a preset (by name, any case): what it sets, the rest at their defaults. */
export function presetValues(
  effect: BuiltInEffect,
  name: string,
): { preset: string; values: Record<string, number> } {
  const preset = effect.presets.find(
    (p) => p.name.toLowerCase() === name.trim().toLowerCase(),
  )
  if (!preset) {
    throw new MixingInputError(
      `${effect.name} has no preset "${name}". It has: ${effect.presets.map((p) => p.name).join(', ')}`,
    )
  }
  const values: Record<string, number> = {}
  for (const param of effect.params) {
    if (!param.meter) values[param.id] = param.default
  }
  for (const [id, value] of preset.values) values[id] = value
  return { preset: preset.name, values }
}

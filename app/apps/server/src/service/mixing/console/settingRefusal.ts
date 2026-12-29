import type { FxParamDef } from '@church-hub/mixer-osc'

/** Why a model's setting can't be set to this: none of its choices, or out of its range; null when it can. */
export function settingRefusal(
  { name, choice, choices = [], min, max }: FxParamDef,
  value: string | number | boolean,
): string | null {
  if (choice) {
    const has =
      typeof value === 'number'
        ? choices[value] !== undefined
        : choices.includes(String(value))
    return has ? null : `${name} is one of ${choices.join(', ')}`
  }
  const number = Number(value)
  const [low, high] = [Math.min(min, max), Math.max(min, max)]
  return number >= low && number <= high
    ? null
    : `${name}: ${value} is out of range (${low} to ${high})`
}

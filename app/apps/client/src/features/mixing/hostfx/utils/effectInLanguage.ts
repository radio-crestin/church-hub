import type { TFunction } from 'i18next'

import { catalogKey } from './catalogKey'
import type { EffectInfo, EffectParamInfo } from '../types'

function paramInLanguage(
  param: EffectParamInfo,
  say: (path: string, english: string) => string,
): EffectParamInfo {
  const path = `params.${catalogKey.param(param.id)}`
  const choices = param.choices?.map((choice, i) =>
    say(`${path}.choices.${i}`, choice),
  )
  const at =
    typeof param.default === 'string'
      ? (param.choices?.indexOf(param.default) ?? -1)
      : -1
  return {
    ...param,
    name: say(`${path}.name`, param.name),
    ...(param.help && { help: say(`${path}.help`, param.help) }),
    ...(choices && { choices }),
    ...(at >= 0 && choices && { default: choices[at] }),
  }
}

/**
 * A built-in effect with what a person reads (its description, its
 * parameters' names, help and choices, its presets' names and descriptions)
 * in their language, from the `hostFxCatalog` texts; English where they
 * have none yet. A preset keeps its English `name`, what the server takes.
 */
export function effectInLanguage(effect: EffectInfo, t: TFunction): EffectInfo {
  const say = (path: string, english: string) =>
    t(`hostFxCatalog:${effect.id}.${path}`, { defaultValue: english })
  return {
    ...effect,
    description: say('description', effect.description),
    params: effect.params.map((param) => paramInLanguage(param, say)),
    presets: effect.presets.map((preset) => {
      const path = `presets.${catalogKey.preset(preset.name)}`
      return {
        ...preset,
        label: say(`${path}.name`, preset.name),
        description: say(`${path}.description`, preset.description),
      }
    }),
  }
}

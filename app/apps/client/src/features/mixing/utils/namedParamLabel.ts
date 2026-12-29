import type { TFunction } from 'i18next'

import { paramLabel } from './paramLabel'
import { isModelChoice } from './wingModelNames'
import { fxParamName } from '../routing-fx/effects/fxParamName'
import type { NamedSetting } from '../types'

export interface NamedParam {
  param: string
  /** What its model calls it, for a numbered setting. */
  setting?: Pick<NamedSetting, 'name'>
  /** Its choices, or what it was changed from and to: they tell a model from a mode. */
  values: readonly unknown[]
}

/** A parameter's name away from its block: "Fader", "Compressor model", or a model's own setting by its name, "Compressor: Gain". */
export function namedParamLabel(
  { param, setting, values }: NamedParam,
  t: TFunction,
): string {
  const block = /^(gate|eq|dyn)\//.exec(param)?.[1]
  if (setting) {
    const name = fxParamName(setting.name)
    return block
      ? t('mixing:param.modelSetting', {
          device: t(`mixing:detail.device.${block}`),
          name,
        })
      : name
  }
  return block && isModelChoice(param, values)
    ? t(`mixing:param.model.${block}`)
    : paramLabel(param, t)
}

import type { TFunction } from 'i18next'

import type { ConsoleSetting, MixParam } from '../types'

/** `eq/2/g` → `eq_n_g`, `config/chlink/1-2` → `config_chlink_n`: one translation per kind of setting. */
export function settingKey(param: string): string {
  return param
    .split('/')
    .map((segment) => (/^\d+(?:-\d+)?$/.test(segment) ? 'n' : segment))
    .join('_')
}

/** A setting's name as the inspector shows it ("Gain", "Threshold"), else the console's own description. */
export function settingLabel(
  { target, param }: MixParam,
  description: string | undefined,
  t: TFunction,
): string {
  if (param === 'on') return t('mixing:changes.param.on')
  if (param === 'level') {
    return target.kind === 'send'
      ? t('mixing:settings.param.send_level')
      : t('mixing:changes.param.level')
  }
  return t(`mixing:settings.param.${settingKey(param)}`, {
    defaultValue: description ?? param,
  })
}

export const consoleSettingLabel = (setting: ConsoleSetting, t: TFunction) =>
  settingLabel(setting, setting.description, t)

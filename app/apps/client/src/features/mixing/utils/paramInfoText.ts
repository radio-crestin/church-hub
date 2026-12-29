import type { TFunction } from 'i18next'

import type { MixParamInfo } from '../types'

/** The key of a parameter's explanation: EQ bands share one, sends share one. */
function infoKey({ target, param }: MixParamInfo): string {
  if (target.kind === 'send' || /^mix\/(?:\d{2}|mx?\d)\//.test(param)) {
    return `send.${param.split('/').at(-1)}`
  }
  if (target.kind === 'headamp') return `input.${param}`
  if (target.kind === 'fx' && /^par\//.test(param)) return 'fx.par'
  const band = /^eq\/\d\/(\w+)$/.exec(param)
  if (band) return `eq.${band[1]}`
  return param.replace(/^preamp\//, 'input/').replaceAll('/', '.')
}

/** What a control does, for the tooltip: "Gate: closes the channel below this level."; its name when there is no text for it. */
export function paramInfoText(
  info: MixParamInfo,
  label: string,
  t: TFunction,
): string {
  return t(`mixing:detail.info.${infoKey(info)}`, { defaultValue: label })
}

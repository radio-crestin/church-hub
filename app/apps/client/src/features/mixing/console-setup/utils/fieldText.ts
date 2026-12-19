import type { TFunction } from 'i18next'

import { paramLabel } from '../../utils/paramLabel'
import type { DiffEntry } from '../types'

/** Mix fields the app's parameter names say differently from the scene. */
const MIX_FIELD: Record<string, string> = {
  fader: 'mixing:param.level',
  on: 'mixing:consoleSetup.scene.field.channelOn',
  pan: 'mixing:param.mix.pan',
  st: 'mixing:consoleSetup.scene.field.st',
  mono: 'mixing:consoleSetup.scene.field.mono',
  mlevel: 'mixing:consoleSetup.scene.field.mlevel',
}

/** A send from a strip: "Bus 3 send level" (a bus or the main sends to matrices). */
function sendText(entry: DiffEntry, to: string, field: string, t: TFunction) {
  const intoMatrix = /^(bus|main)\//.test(entry.strip)
  return t('mixing:consoleSetup.scene.field.send', {
    target: t(`mixing:strip.${intoMatrix ? 'matrix' : 'bus'}`, {
      number: Number(to),
    }),
    what: t(`mixing:consoleSetup.scene.field.sendPart.${field}`, {
      defaultValue: field,
    }),
  })
}

/**
 * One changed field in the app's words, as the Changes view names it
 * ("Band 2 Frequency", "Threshold", "Bus 3 send level"); the scene's own
 * label for a field the app has no name for yet.
 */
export function fieldText(entry: DiffEntry, t: TFunction): string {
  const path = entry.address
    .replace(/^\//, '')
    .split('/')
    .slice(entry.strip.split('/').length)
  const [head = '', second = '', third = ''] = path
  if (head === 'mix' && path.length === 3)
    return sendText(entry, second, third, t)
  if (head === 'mix' && MIX_FIELD[second]) return t(MIX_FIELD[second])
  if (head === 'config' && (second === 'name' || second === 'color'))
    return paramLabel(second, t)
  if (head === 'config' && (second === 'icon' || second === 'source'))
    return t(`mixing:consoleSetup.scene.field.${second}`)
  const param = path.join('/')
  const label = paramLabel(param, t)
  return label === param ? entry.fieldLabel : label
}

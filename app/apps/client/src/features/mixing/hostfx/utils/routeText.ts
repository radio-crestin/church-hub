import type { TFunction } from 'i18next'

import { numberList } from './numberList'
import { returnText } from './returnText'
import type { EngineMapping, HostFxRequest } from '../types'

/**
 * A slot's routing in words: "Send · Bus 5 → USB 9 → returns on Ch 31–32",
 * "Insert · Ch 1 ⇄ USB 1 (7 more of its block pass through)". Without the
 * engine mapping (a plan not made yet), only the console's ends.
 */
export function routeText(
  request: HostFxRequest,
  t: TFunction,
  engine?: EngineMapping,
): string {
  const usb = engine?.inputs.length
    ? t('hostFx.route.usb', { list: numberList(engine.inputs) })
    : null
  if (request.kind === 'insert') {
    const channel = t('hostFx.route.channel', { n: request.channel })
    const through = engine?.passthrough.length
      ? ` ${t('hostFx.route.passthrough', { count: engine.passthrough.length })}`
      : ''
    return `${t('hostFx.kind.insert')} · ${usb ? `${channel} ⇄ ${usb}` : channel}${through}`
  }
  const source = request.fxSend
    ? t('hostFx.route.fxSend', { n: request.fxSend })
    : t('hostFx.route.bus', { n: request.bus })
  const back = t('hostFx.route.returnsOn', { target: returnText(request, t) })
  return `${t('hostFx.kind.send')} · ${[source, usb, back].filter(Boolean).join(' → ')}`
}

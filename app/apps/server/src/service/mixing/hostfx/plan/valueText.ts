import { xairUsbSourceLabel } from '@church-hub/mixer-osc'

import { x32OutputSourceText } from './x32OutputSourceText'
import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { usbText } from '../../planText/usbText'
import type { RoutingKind } from '../../routing/types'
import { usbOfReturnSource } from '../../routing/usbOfReturnSource'

const TAPS = new Set(['AIN', 'IN', 'PREEQ', 'POSTEQ', 'PRE', 'POST'])

/** A routing value in words, where it is a code; undefined where it already reads well (card sources). */
export function valueText(
  kind: RoutingKind,
  address: string,
  value: string | number,
): PlanText | undefined {
  const code =
    typeof value === 'number' || /^\d+$/.test(value) ? Number(value) : undefined
  if (/^\/routing\/usb\/\d\d(\/src)?$/.test(address))
    return code === undefined ? undefined : rawText(xairUsbSourceLabel(code))
  if (address.startsWith('/routing/usb/') && address.endsWith('/pos')) {
    const [tap = '', mute] = String(value).split('+')
    const said = TAPS.has(tap) ? text(`value.tap.${tap}`) : rawText(tap)
    return mute ? text('value.followsMute', { tap: said }) : said
  }
  if (kind === 'x32' && /^\/outputs\/(main|aux|p16)\/\d\d\/src$/.test(address))
    return code === undefined ? undefined : x32OutputSourceText(code)
  if (address.endsWith('/preamp/rtnsw'))
    return text(value === 'ON' ? 'value.usbReturn' : 'value.itsInput')
  if (kind === 'xair' && address.endsWith('/config/rtnsrc')) {
    const aux = address.startsWith('/rtn/')
    const usb = usbOfReturnSource(aux ? 17 : 1, value)
    if (usb === undefined) return undefined
    return usbText(aux ? [usb, usb + 1] : [usb])
  }
  if (address.endsWith('/mix/on'))
    return text(value === 'ON' ? 'value.on' : 'value.muted')
  if (address.endsWith('/config/name') && value === '')
    return text('value.noName')
  return undefined
}

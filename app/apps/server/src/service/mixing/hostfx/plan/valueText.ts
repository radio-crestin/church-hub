import { xairUsbSourceLabel } from '@church-hub/mixer-osc'

import { x32OutputSourceLabel } from './x32OutputSourceLabel'
import type { RoutingKind } from '../../routing/types'
import { usbOfReturnSource } from '../../routing/usbOfReturnSource'

const TAP_TEXT: Record<string, string> = {
  AIN: 'Analog in (raw)',
  IN: 'Input (after the USB switch)',
  PREEQ: 'Pre-EQ',
  POSTEQ: 'Post-EQ',
  PRE: 'Pre-fader',
  POST: 'Post-fader',
}

/** A routing value in words, where it is a code; undefined where it already reads well (card sources). */
export function valueText(
  kind: RoutingKind,
  address: string,
  value: string | number,
): string | undefined {
  const code =
    typeof value === 'number' || /^\d+$/.test(value) ? Number(value) : undefined
  if (/^\/routing\/usb\/\d\d(\/src)?$/.test(address))
    return code === undefined ? undefined : xairUsbSourceLabel(code)
  if (address.startsWith('/routing/usb/') && address.endsWith('/pos')) {
    const [tap = '', mute] = String(value).split('+')
    return `${TAP_TEXT[tap] ?? tap}${mute ? ', follows mute' : ''}`
  }
  if (kind === 'x32' && /^\/outputs\/(main|aux|p16)\/\d\d\/src$/.test(address))
    return code === undefined ? undefined : x32OutputSourceLabel(code)
  if (address.endsWith('/preamp/rtnsw'))
    return value === 'ON' ? 'USB return' : 'Its input'
  if (kind === 'xair' && address.endsWith('/config/rtnsrc')) {
    const aux = address.startsWith('/rtn/')
    const usb = usbOfReturnSource(aux ? 17 : 1, value)
    if (usb === undefined) return undefined
    return aux ? `USB ${usb}-${usb + 1}` : `USB ${usb}`
  }
  if (address.endsWith('/mix/on')) return value === 'ON' ? 'On' : 'Muted'
  if (address.endsWith('/config/name') && value === '') return 'no name'
  return undefined
}

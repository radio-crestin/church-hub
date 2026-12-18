import { LIMITS } from './modelLimits'
import type { ReturnNow } from '../types'

/** "Aux return", "FX return 2" (X Air return strips). */
export const returnLabel = (strip: string) =>
  strip === 'rtn/aux' ? 'Aux return' : `FX return ${strip.slice(4)}`

/** What an X Air return strip carries now, in words; empty when it is free. */
export function returnInUse(r: ReturnNow): string[] {
  const buses = r.sends.filter((s) => s <= LIMITS.xair.buses)
  const fx = r.sends
    .filter((s) => s > LIMITS.xair.buses)
    .map((s) => s - LIMITS.xair.buses)
  const sends = [
    ...(buses.length ? [`Bus ${buses.join('/')}`] : []),
    ...(fx.length ? [`FX ${fx.join('/')}`] : []),
  ]
  return [
    ...(r.name ? [`named "${r.name}"`] : []),
    ...(r.usb !== undefined ? [`plays USB ${r.usb}-${r.usb + 1}`] : []),
    ...(r.on && r.faderDb > -90 ? ['unmuted with its fader up'] : []),
    ...(sends.length ? [`sends to ${sends.join(' and ')}`] : []),
  ]
}

import { pad2 } from '@church-hub/mixer-osc'

import { FOLLOW_SIZES } from './followSizes'
import type { RoutingKind } from '../../routing/types'

type Read = (address: string) => string | number | undefined

/** A bitmap as the console reports it: a number, or `%0101` in a scene read. */
function bits(value: string | number | undefined): number {
  if (typeof value === 'string' && value.startsWith('%')) {
    return Number.parseInt(value.slice(1), 2) || 0
  }
  return Number(value ?? 0) || 0
}

const isOff = (value: string | number | undefined) =>
  value === 'OFF' || value === 0 || value === '0'
const isOn = (value: string | number | undefined) =>
  value === 'ON' || value === 1 || value === '1'

/**
 * Whether channel `ch` is heard on the console: switched on, none of its DCAs off, none of its mute groups on. What
 * the console never reported counts as open.
 */
export function channelOpen(
  read: Read,
  kind: RoutingKind,
  ch: number,
): boolean {
  const c = `/ch/${pad2(ch)}`
  if (isOff(read(`${c}/mix/on`))) return false
  const size = FOLLOW_SIZES[kind]
  const dcas = bits(read(`${c}/grp/dca`))
  for (let d = 0; d < size.dcas; d++) {
    if (dcas & (1 << d) && isOff(read(`/dca/${d + 1}/on`))) return false
  }
  const groups = bits(read(`${c}/grp/mute`))
  for (let g = 0; g < size.muteGroups; g++) {
    if (groups & (1 << g) && isOn(read(`/config/mute/${g + 1}`))) return false
  }
  return true
}

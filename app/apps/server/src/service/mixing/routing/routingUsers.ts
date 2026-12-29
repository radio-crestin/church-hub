import { pad2 } from '@church-hub/mixer-osc'

import { listPendingRestores } from './listPendingRestores'
import { readRouting } from './readRouting'
import { reservedAddresses } from './reservedAddresses'
import type { RoutingKind } from './types'
import { mixerFamily } from '../family/mixerFamily'
import type { PlanText } from '../planText/planText'
import { currentConsole } from '../recordings/currentConsole'
import { readRooms } from '../rooms/readRooms'
import type { PhysicalPort } from '../rooms/types'

/**
 * One output or USB send Church Hub relies on, and who: a monitor, a Host
 * FX slot, the solo loop or a running recording (`text`, said by the app),
 * or a room's speaker plugged into it (`speaker`).
 */
export interface RoutingUser {
  /** The routing address, as the console names it: `/routing/usb/03/src`, `/routing/aux/02`. */
  address: string
  text?: PlanText
  speaker?: { name: string; room: string }
}

/** The routing address of a speaker's socket on an X Air or a WING; null for a socket it has no routing for. */
function socketAddress(kind: RoutingKind, port: PhysicalPort): string | null {
  if (kind === 'wing') {
    return port.port === 'local' || port.port === 'aux'
      ? `/routing/${port.port}/${pad2(port.number)}/grp`
      : null
  }
  switch (port.port) {
    case 'main':
      return '/routing/main/01'
    case 'aux':
    case 'p16':
      return `/routing/${port.port}/${pad2(port.number)}`
    default:
      return null
  }
}

/**
 * What a change to the connected X Air's or WING's routing would take from Church Hub:
 * the USB sends and routing that monitors, Host FX and the solo loop hold,
 * the routing a recording or the playback changed and will put back, and
 * the outs the rooms' speakers are plugged into. Read when Routing & FX
 * opens; an X32 has none of these addresses.
 */
export async function routingUsers(): Promise<RoutingUser[]> {
  const { session, key } = currentConsole()
  const kind = mixerFamily(session.address.kind)
  if (kind === 'x32') return []
  const users: RoutingUser[] = []
  const snapshot = await readRouting(session)
  for (const [address, text] of reservedAddresses(key, snapshot)) {
    users.push({ address, text })
  }
  for (const restore of listPendingRestores(key)) {
    for (const address of Object.keys(restore.before)) {
      users.push({ address, text: restore.holder })
    }
  }
  for (const room of readRooms()) {
    for (const speaker of room.speakers) {
      const output = speaker.output
      if (!output?.physical) continue
      if (output.deviceId !== undefined && output.deviceId !== key) continue
      const address = socketAddress(kind, output.physical)
      if (address) {
        users.push({
          address,
          speaker: { name: speaker.name, room: room.name },
        })
      }
    }
  }
  return users
}

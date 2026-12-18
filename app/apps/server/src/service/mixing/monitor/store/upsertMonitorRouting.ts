import { getDatabase } from '../../../../db'
import { mixingMonitorRoutings } from '../../../../db/schema/mixing'
import { emitMixingEvent } from '../../mixingEvents'
import type { MonitorRouting } from '../types'

/** Stores the routing as given, and tells the Mixing pages. */
export function upsertMonitorRouting(routing: MonitorRouting): MonitorRouting {
  const row = {
    mix: JSON.stringify(routing.mix),
    mixerKind: routing.mixerKind,
    label: routing.label,
    usbChannels: JSON.stringify(routing.usbChannels),
    requires: JSON.stringify(routing.requires),
    restore: JSON.stringify(routing.restore),
    groupId: routing.groupId,
    createdAt: new Date(routing.createdAt),
    updatedAt: new Date(routing.updatedAt),
  }
  getDatabase()
    .insert(mixingMonitorRoutings)
    .values({ ...row, consoleId: routing.consoleId, mixKey: routing.mixKey })
    .onConflictDoUpdate({
      target: [mixingMonitorRoutings.consoleId, mixingMonitorRoutings.mixKey],
      set: row,
    })
    .run()
  emitMixingEvent({ type: 'monitor' })
  return routing
}

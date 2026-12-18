import { asc, eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingMonitorRoutings } from '../../../../db/schema/mixing'
import type { RoutingKind } from '../../routing/types'
import type { MonitorRouting } from '../types'

type Row = typeof mixingMonitorRoutings.$inferSelect

function toRouting(row: Row): MonitorRouting {
  return {
    consoleId: row.consoleId,
    mixKey: row.mixKey,
    mix: JSON.parse(row.mix),
    mixerKind: row.mixerKind as RoutingKind,
    label: row.label,
    usbChannels: JSON.parse(row.usbChannels),
    requires: JSON.parse(row.requires),
    restore: JSON.parse(row.restore),
    groupId: row.groupId,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }
}

/** A console's monitor routings, oldest first. */
export function readMonitorRoutings(consoleId: string): MonitorRouting[] {
  return getDatabase()
    .select()
    .from(mixingMonitorRoutings)
    .where(eq(mixingMonitorRoutings.consoleId, consoleId))
    .orderBy(asc(mixingMonitorRoutings.createdAt))
    .all()
    .map(toRouting)
}

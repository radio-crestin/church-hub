import { asc, eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingHostFxSlots } from '../../../../db/schema/mixing'
import type { RoutingKind } from '../../routing/types'
import type { HostFxKind, HostFxSlot } from '../types'

type Row = typeof mixingHostFxSlots.$inferSelect

function toSlot(row: Row): HostFxSlot {
  return {
    consoleId: row.consoleId,
    slotId: row.slotId,
    name: row.name,
    label: row.label,
    kind: row.kind as HostFxKind,
    mixerKind: row.mixerKind as RoutingKind,
    request: JSON.parse(row.request),
    requires: JSON.parse(row.requires),
    engine: JSON.parse(row.engine),
    restore: JSON.parse(row.restore),
    notes: JSON.parse(row.notes),
    groupId: row.groupId,
    pingGroupId: row.pingGroupId,
    chain: JSON.parse(row.chain),
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }
}

/** A console's Host FX slots, oldest first. */
export function readSlots(consoleId: string): HostFxSlot[] {
  return getDatabase()
    .select()
    .from(mixingHostFxSlots)
    .where(eq(mixingHostFxSlots.consoleId, consoleId))
    .orderBy(asc(mixingHostFxSlots.createdAt))
    .all()
    .map(toSlot)
}

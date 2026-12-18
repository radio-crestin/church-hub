import { asc, eq } from 'drizzle-orm'

import type { VirtualSettings } from './virtualSections'
import { getDatabase } from '../../../../db'
import { mixingVirtualConfigs } from '../../../../db/schema'
import { MixingNotFoundError } from '../../console/mixingErrors'
import type { MixerConfiguration } from '../types'

type Row = typeof mixingVirtualConfigs.$inferSelect

const toConfiguration = (row: Row): MixerConfiguration => ({
  id: row.id,
  name: row.name,
  createdAt: row.createdAt.getTime(),
  updatedAt: row.updatedAt.getTime(),
})

/** The virtual mixer's saved configurations, by name. */
export function listVirtualConfigs(): MixerConfiguration[] {
  return getDatabase()
    .select()
    .from(mixingVirtualConfigs)
    .orderBy(asc(mixingVirtualConfigs.name))
    .all()
    .map(toConfiguration)
}

/** One saved configuration with its settings; throws MixingNotFoundError. */
export function getVirtualConfig(
  id: number,
): MixerConfiguration & { settings: VirtualSettings } {
  const row = getDatabase()
    .select()
    .from(mixingVirtualConfigs)
    .where(eq(mixingVirtualConfigs.id, id))
    .get()
  if (!row) throw new MixingNotFoundError('No such configuration')
  return {
    ...toConfiguration(row),
    settings: JSON.parse(row.settings) as VirtualSettings,
  }
}

/** Saves a new configuration (no id) or rewrites one: its name, its settings, or both. */
export function upsertVirtualConfig(entry: {
  id?: number
  name?: string
  settings?: VirtualSettings
}): MixerConfiguration {
  const now = new Date()
  const set = {
    ...(entry.name !== undefined && { name: entry.name.trim() }),
    ...(entry.settings && { settings: JSON.stringify(entry.settings) }),
    updatedAt: now,
  }
  const db = getDatabase()
  const row =
    entry.id === undefined
      ? db
          .insert(mixingVirtualConfigs)
          .values({
            name: entry.name?.trim() ?? '',
            settings: JSON.stringify(entry.settings ?? {}),
            createdAt: now,
            updatedAt: now,
          })
          .returning()
          .get()
      : db
          .update(mixingVirtualConfigs)
          .set(set)
          .where(eq(mixingVirtualConfigs.id, entry.id))
          .returning()
          .get()
  if (!row) throw new MixingNotFoundError('No such configuration')
  return toConfiguration(row)
}

/** Deletes a configuration; false when there was none. */
export function deleteVirtualConfig(id: number): boolean {
  return (
    getDatabase()
      .delete(mixingVirtualConfigs)
      .where(eq(mixingVirtualConfigs.id, id))
      .returning()
      .all().length > 0
  )
}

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

/** A virtual mixer's saved configurations, by name. */
export function listVirtualConfigs(mixerId: string): MixerConfiguration[] {
  return getDatabase()
    .select()
    .from(mixingVirtualConfigs)
    .where(eq(mixingVirtualConfigs.mixerId, mixerId))
    .orderBy(asc(mixingVirtualConfigs.name))
    .all()
    .map(toConfiguration)
}

/** One saved configuration with its settings; throws MixingNotFoundError. */
export function getVirtualConfig(
  id: number,
): MixerConfiguration & { mixerId: string; settings: VirtualSettings } {
  const row = getDatabase()
    .select()
    .from(mixingVirtualConfigs)
    .where(eq(mixingVirtualConfigs.id, id))
    .get()
  if (!row) throw new MixingNotFoundError('No such configuration')
  return {
    ...toConfiguration(row),
    mixerId: row.mixerId,
    settings: JSON.parse(row.settings) as VirtualSettings,
  }
}

/** Saves a new configuration of a mixer or rewrites one (`id`): its name, its settings, or both. */
export function upsertVirtualConfig(
  entry: { name?: string; settings?: VirtualSettings } & (
    | { id: number }
    | { mixerId: string }
  ),
): MixerConfiguration {
  const now = new Date()
  const set = {
    ...(entry.name !== undefined && { name: entry.name.trim() }),
    ...(entry.settings && { settings: JSON.stringify(entry.settings) }),
    updatedAt: now,
  }
  const db = getDatabase()
  const row =
    'mixerId' in entry
      ? db
          .insert(mixingVirtualConfigs)
          .values({
            mixerId: entry.mixerId,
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

/** Puts a removed mixer's configuration back, under its id (nothing else can have it: ids are never used again). */
export function insertVirtualConfig(
  config: MixerConfiguration & { mixerId: string; settings: VirtualSettings },
): void {
  getDatabase()
    .insert(mixingVirtualConfigs)
    .values({
      ...config,
      settings: JSON.stringify(config.settings),
      createdAt: new Date(config.createdAt),
      updatedAt: new Date(config.updatedAt),
    })
    .run()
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

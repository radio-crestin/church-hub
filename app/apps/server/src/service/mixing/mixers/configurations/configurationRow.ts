import { and, eq } from 'drizzle-orm'

import {
  listActiveConfigurations,
  upsertActiveConfiguration,
} from './activeConfigurations'
import { getDatabase } from '../../../../db'
import { mixingScenes, mixingVirtualConfigs } from '../../../../db/schema'
import { emitMixingEvent } from '../../mixingEvents'
import type { MixerRef } from '../types'

const isConsoles = (mixerId: string, id: number) =>
  and(
    eq(mixingScenes.id, id),
    eq(mixingScenes.kind, 'configuration'),
    eq(mixingScenes.consoleId, mixerId),
  )
const isVirtuals = (mixerId: string, id: number) =>
  and(
    eq(mixingVirtualConfigs.id, id),
    eq(mixingVirtualConfigs.mixerId, mixerId),
  )

/** A mixer's saved configuration whole, as the change log keeps it; '' : it has none by this id. */
export function readConfigurationRow(
  { kind, id: mixerId }: MixerRef,
  id: number,
): string {
  const db = getDatabase()
  const row =
    kind === 'virtual'
      ? db
          .select()
          .from(mixingVirtualConfigs)
          .where(isVirtuals(mixerId, id))
          .get()
      : db.select().from(mixingScenes).where(isConsoles(mixerId, id)).get()
  return row ? JSON.stringify(row) : ''
}

/**
 * Puts a mixer's saved configuration back as readConfigurationRow gave it, under its id and dates, or takes it out
 * (''): a mixer on it stays as it sounds, on its default one.
 */
export function writeConfigurationRow(
  mixer: MixerRef,
  id: number,
  value: string,
): void {
  const db = getDatabase()
  const isVirtual = mixer.kind === 'virtual'
  // One made again takes the place of what is there.
  if (isVirtual) {
    db.delete(mixingVirtualConfigs).where(isVirtuals(mixer.id, id)).run()
  } else {
    db.delete(mixingScenes).where(isConsoles(mixer.id, id)).run()
  }
  if (value) {
    const row = JSON.parse(value)
    const dated = {
      ...row,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    }
    if (isVirtual) db.insert(mixingVirtualConfigs).values(dated).run()
    else db.insert(mixingScenes).values(dated).run()
  } else if (listActiveConfigurations()[mixer.id]?.configId === id) {
    upsertActiveConfiguration(mixer.id, null)
  }
  if (!isVirtual) emitMixingEvent({ type: 'scenes' })
  emitMixingEvent({ type: 'mixers' })
}

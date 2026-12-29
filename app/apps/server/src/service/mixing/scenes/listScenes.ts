import { and, desc, eq, notInArray, type SQL } from 'drizzle-orm'

import { toMixScene } from './toMixScene'
import type { MixScene, SceneKind } from './types'
import { getDatabase } from '../../../db'
import { mixingScenes } from '../../../db/schema'

export interface SceneFilter {
  kind?: SceneKind
  /** One saved console's (Settings › Mixing › Devices). */
  consoleId?: string
}

/** Snapshots and backups (configurations only when asked by kind), newest first, without their lines. */
export function listScenes(filter: SceneFilter = {}): MixScene[] {
  const where: SQL[] = []
  where.push(
    filter.kind
      ? eq(mixingScenes.kind, filter.kind)
      : notInArray(mixingScenes.kind, ['configuration', 'default']),
  )
  if (filter.consoleId) where.push(eq(mixingScenes.consoleId, filter.consoleId))
  return getDatabase()
    .select()
    .from(mixingScenes)
    .where(and(...where))
    .orderBy(desc(mixingScenes.createdAt), desc(mixingScenes.id))
    .all()
    .map(toMixScene)
}

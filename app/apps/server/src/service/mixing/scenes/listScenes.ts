import { and, desc, eq, type SQL } from 'drizzle-orm'

import { toMixScene } from './toMixScene'
import type { MixScene, SceneKind } from './types'
import { getDatabase } from '../../../db'
import { mixingScenes } from '../../../db/schema'

export interface SceneFilter {
  kind?: SceneKind
  /** One saved console's (Settings › Consoles). */
  consoleId?: string
}

/** Snapshots and backups, newest first, without their lines. */
export function listScenes(filter: SceneFilter = {}): MixScene[] {
  const where: SQL[] = []
  if (filter.kind) where.push(eq(mixingScenes.kind, filter.kind))
  if (filter.consoleId) where.push(eq(mixingScenes.consoleId, filter.consoleId))
  return getDatabase()
    .select()
    .from(mixingScenes)
    .where(where.length > 0 ? and(...where) : undefined)
    .orderBy(desc(mixingScenes.createdAt), desc(mixingScenes.id))
    .all()
    .map(toMixScene)
}

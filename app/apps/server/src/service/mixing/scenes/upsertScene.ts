import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'

import { checkNotDefault } from './checkNotDefault'
import { toMixScene } from './toMixScene'
import type { MixScene, SceneFamily, SceneKind, SceneOrigin } from './types'
import { getDatabase } from '../../../db'
import { mixingScenes } from '../../../db/schema'
import { emitMixingEvent } from '../mixingEvents'

export interface SceneEntry {
  kind: SceneKind
  origin: SceneOrigin
  consoleId: string | null
  family: SceneFamily
  name: string
  lines: string[]
  /** Nodes the console never answered for when it was read: a part scene. */
  missing?: string[]
}

/** The lines' fingerprint: two scenes alike have the same one. */
export function sceneHash(lines: string[]): string {
  return createHash('sha256').update(lines.join('\n')).digest('hex')
}

/** Stores a new scene; returns it. */
export function insertScene(entry: SceneEntry): MixScene {
  const now = new Date()
  const row = getDatabase()
    .insert(mixingScenes)
    .values({
      kind: entry.kind,
      origin: entry.origin,
      consoleId: entry.consoleId,
      family: entry.family,
      name: entry.name.trim(),
      scn: entry.lines.join('\n'),
      nodeCount: entry.lines.length,
      missing: entry.missing?.length ? JSON.stringify(entry.missing) : null,
      hash: sceneHash(entry.lines),
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get()
  emitMixingEvent({ type: 'scenes' })
  return toMixScene(row)
}

/** Renames a scene; null when there's none with that id. A default configuration is refused. */
export function renameScene(id: number, name: string): MixScene | null {
  checkNotDefault(id)
  const row = getDatabase()
    .update(mixingScenes)
    .set({ name: name.trim(), updatedAt: new Date() })
    .where(eq(mixingScenes.id, id))
    .returning()
    .get()
  if (!row) return null
  emitMixingEvent({ type: 'scenes' })
  return toMixScene(row)
}

/** Rewrites a scene's lines with what was read now (a configuration saved again); null when there's none with that id. */
export function replaceSceneLines(
  id: number,
  lines: string[],
  missing: string[],
): MixScene | null {
  const row = getDatabase()
    .update(mixingScenes)
    .set({
      scn: lines.join('\n'),
      nodeCount: lines.length,
      missing: missing.length ? JSON.stringify(missing) : null,
      hash: sceneHash(lines),
      updatedAt: new Date(),
    })
    .where(eq(mixingScenes.id, id))
    .returning()
    .get()
  if (!row) return null
  emitMixingEvent({ type: 'scenes' })
  return toMixScene(row)
}

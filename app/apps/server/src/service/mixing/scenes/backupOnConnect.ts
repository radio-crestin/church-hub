import { and, desc, eq, inArray } from 'drizzle-orm'

import { diffLines } from './diffLines'
import { logWhileAway } from './logWhileAway'
import { sharedConsoleScene } from './sharedConsoleScene'
import { toMixSceneWithLines } from './toMixScene'
import { insertScene, sceneHash } from './upsertScene'
import { getDatabase } from '../../../db'
import { mixingScenes } from '../../../db/schema'
import { saveInBackground } from '../../../db/writeTurns'
import { mixingLogger } from '../logger'
import { emitMixingEvent, onMixingEvent } from '../mixingEvents'

/** Connect backups kept per console; the oldest go first. Manual ones stay. */
export const CONNECT_BACKUPS_KEPT = 20

function newestBackup(consoleId: string) {
  const row = getDatabase()
    .select()
    .from(mixingScenes)
    .where(
      and(
        eq(mixingScenes.kind, 'backup'),
        eq(mixingScenes.consoleId, consoleId),
      ),
    )
    .orderBy(desc(mixingScenes.createdAt), desc(mixingScenes.id))
    .get()
  return row ? toMixSceneWithLines(row) : null
}

function pruneConnectBackups(consoleId: string): void {
  const old = getDatabase()
    .select({ id: mixingScenes.id })
    .from(mixingScenes)
    .where(
      and(
        eq(mixingScenes.kind, 'backup'),
        eq(mixingScenes.origin, 'connect'),
        eq(mixingScenes.consoleId, consoleId),
      ),
    )
    .orderBy(desc(mixingScenes.createdAt), desc(mixingScenes.id))
    .all()
    .slice(CONNECT_BACKUPS_KEPT)
  if (old.length === 0) return
  getDatabase()
    .delete(mixingScenes)
    .where(
      inArray(
        mixingScenes.id,
        old.map((row) => row.id),
      ),
    )
    .run()
  emitMixingEvent({ type: 'scenes' })
}

/**
 * A saved console just connected: keeps a full backup of it, unless it is
 * the same as its newest one, and logs what changed on it since that one as
 * the console's own changes (made while Church Hub was off or elsewhere).
 * A read the console answered only in part is kept too, with its missing
 * nodes, so the next connect diffs against what this one logged and never
 * logs the same change twice; nodes either side lacks are unknown, not changed.
 */
export async function backupConnectedConsole(): Promise<void> {
  const scene = await sharedConsoleScene()
  const { consoleId } = scene
  if (!consoleId) return
  await saveInBackground(() => {
    const newest = newestBackup(consoleId)
    if (newest && sceneHash(newest.lines) === sceneHash(scene.lines)) return
    if (newest && newest.family === scene.family) {
      logWhileAway(diffLines(newest.lines, scene.lines, scene.family))
    }
    insertScene({ ...scene, kind: 'backup', origin: 'connect', name: '' })
    pruneConnectBackups(consoleId)
  })
}

let started = false

/** Backs up each saved console as it connects (and comes back after it was lost). */
export function backupOnConnect(): void {
  if (started) return
  started = true
  onMixingEvent((event) => {
    if (event.type !== 'status' || event.status.state !== 'connected') return
    backupConnectedConsole().catch((error) =>
      mixingLogger.warn('The connect backup failed', { error: String(error) }),
    )
  })
}

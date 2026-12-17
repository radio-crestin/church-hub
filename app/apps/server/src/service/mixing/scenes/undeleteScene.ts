import { takeDeletedScene } from './deletedScenes'
import { toMixScene } from './toMixScene'
import type { MixScene } from './types'
import { getDatabase } from '../../../db'
import { mixingScenes } from '../../../db/schema'
import { MixingNotFoundError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

/**
 * A delete's Undo: puts the scene back as it was (its id, origin and
 * dates), so a connect backup is still pruned as one. Throws
 * MixingNotFoundError when it was deleted too long ago.
 */
export function undeleteScene(id: number): MixScene {
  const row = takeDeletedScene(id)
  if (!row) {
    throw new MixingNotFoundError('It was deleted too long ago to bring back')
  }
  const [back] = getDatabase()
    .insert(mixingScenes)
    .values(row)
    .returning()
    .all()
  emitMixingEvent({ type: 'scenes' })
  return toMixScene(back!)
}

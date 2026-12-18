import { eq } from 'drizzle-orm'

import { toMixSceneWithLines } from './toMixScene'
import type { MixSceneWithLines } from './types'
import { getDatabase } from '../../../db'
import { mixingScenes } from '../../../db/schema'
import { MixingNotFoundError } from '../console/mixingErrors'

/** A snapshot or backup with its lines; throws MixingNotFoundError when there's none. */
export function getScene(id: number): MixSceneWithLines {
  const row = getDatabase()
    .select()
    .from(mixingScenes)
    .where(eq(mixingScenes.id, id))
    .get()
  if (!row) throw new MixingNotFoundError('No such snapshot or backup')
  return toMixSceneWithLines(row)
}

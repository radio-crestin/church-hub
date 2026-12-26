import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingScenes } from '../../../db/schema'
import { MixingInputError } from '../console/mixingErrors'

/** Throws when scene `id` is a console's default configuration: it is never renamed or deleted, from anywhere. */
export function checkNotDefault(id: number): void {
  const row = getDatabase()
    .select({ id: mixingScenes.id })
    .from(mixingScenes)
    .where(and(eq(mixingScenes.id, id), eq(mixingScenes.kind, 'default')))
    .get()
  if (row) {
    throw new MixingInputError(
      'This is the default configuration of a console: it is not renamed or deleted',
    )
  }
}

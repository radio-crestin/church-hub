import { eq } from 'drizzle-orm'

import { findPerformer } from './findPerformer'
import { requireBand } from './requireBand'
import { requirePerformer } from './requirePerformer'
import type { Performer, PerformerInput } from './types'
import { getDatabase } from '../../../db'
import {
  mixingBandMembers,
  mixingPerformers,
} from '../../../db/schema/mixing-performers'
import { getUserById } from '../../users/users'
import { MixingInputError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'
import { slugify } from '../slugify'
import { mergeFields } from '../stage/mergeFields'
import { uniqueId } from '../uniqueId'

/** Adds a performer (name) or changes one (id): fields left out stay, null clears one; bandIds replaces their bands. */
export function setPerformer(input: PerformerInput): Performer {
  for (const bandId of input.bandIds ?? []) requireBand(bandId)
  if (input.userId != null && !getUserById(input.userId))
    throw new MixingInputError(`No Church Hub user ${input.userId}`)
  const existing = input.id ? findPerformer(input.id) : null
  if (input.id && !existing && !input.name)
    throw new MixingInputError(
      `Performer "${input.id}" does not exist; give a name to create it`,
    )
  const name = input.name?.trim()
  if (!existing && !name)
    throw new MixingInputError(
      'A performer needs an id (to update) or a name (to create)',
    )
  const id =
    existing?.id ??
    uniqueId(slugify(input.id ?? name ?? ''), (c) => findPerformer(c) !== null)
  const now = new Date()
  const row = {
    name: name || existing?.name || '',
    role: input.role ?? existing?.role ?? 'lead-vocal',
    userId:
      input.userId === undefined ? (existing?.userId ?? null) : input.userId,
    voice: JSON.stringify(
      mergeFields(existing?.voice ?? {}, input.voice ?? {}),
    ),
    monitor: JSON.stringify(
      mergeFields(existing?.monitor ?? {}, input.monitor ?? {}),
    ),
    notes:
      input.notes === undefined
        ? (existing?.notes ?? null)
        : input.notes?.trim() || null,
    updatedAt: now,
  }
  getDatabase().transaction((tx) => {
    tx.insert(mixingPerformers)
      .values({ id, createdAt: now, ...row })
      .onConflictDoUpdate({ target: mixingPerformers.id, set: row })
      .run()
    if (input.bandIds === undefined) return
    tx.delete(mixingBandMembers)
      .where(eq(mixingBandMembers.performerId, id))
      .run()
    for (const bandId of new Set(input.bandIds))
      tx.insert(mixingBandMembers).values({ bandId, performerId: id }).run()
  })
  emitMixingEvent({ type: 'performers' })
  return requirePerformer(id)
}

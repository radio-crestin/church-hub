import { findBand } from './findBand'
import { requireBand } from './requireBand'
import type { Band, BandInput } from './types'
import { getDatabase } from '../../../db'
import { mixingBands } from '../../../db/schema/mixing-performers'
import { MixingInputError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'
import { slugify } from '../slugify'
import { mergeFields } from '../stage/mergeFields'
import { uniqueId } from '../uniqueId'

/** Adds a band (name) or changes one (id): its name and sound target (fields left out stay, null clears one). */
export function setBand(input: BandInput): Band {
  const existing = input.id ? findBand(input.id) : null
  const name = input.name?.trim()
  if (input.id && !existing && !name)
    throw new MixingInputError(
      `Band "${input.id}" does not exist; give a name to create it`,
    )
  if (!existing && !name)
    throw new MixingInputError(
      'A band needs an id (to update) or a name (to create)',
    )
  const id =
    existing?.id ??
    uniqueId(slugify(input.id ?? name ?? ''), (c) => findBand(c) !== null)
  const now = new Date()
  const row = {
    name: name || existing?.name || '',
    target: JSON.stringify(
      mergeFields(existing?.target ?? {}, input.target ?? {}),
    ),
    updatedAt: now,
  }
  getDatabase()
    .insert(mixingBands)
    .values({ id, createdAt: now, ...row })
    .onConflictDoUpdate({ target: mixingBands.id, set: row })
    .run()
  emitMixingEvent({ type: 'performers' })
  return requireBand(id)
}

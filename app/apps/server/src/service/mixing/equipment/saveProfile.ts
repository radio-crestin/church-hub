import { findKnownEquipment } from './findKnownEquipment'
import { findSavedProfile } from './findSavedProfile'
import type { EquipmentInput, EquipmentProfile } from './types'
import { upsertEquipmentProfile } from './upsertEquipmentProfile'
import { withoutUndefined } from './withoutUndefined'
import { MixingInputError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'
import { slugify } from '../slugify'

/**
 * Creates a profile or updates the fields given. A built-in model ("SM58")
 * is saved under its own id, starting from its datasheet values; the saved
 * copy then stands in for it.
 */
export function saveProfile(input: EquipmentInput): EquipmentProfile {
  const known = findKnownEquipment(input.name, input.kind)
  const id = slugify(known?.name ?? input.name)
  const existing = findSavedProfile(id)
  if (existing && existing.kind !== input.kind) {
    throw new MixingInputError(
      `"${existing.name}" is already saved as a ${existing.kind} profile; use another name or remove it first`,
    )
  }
  const { aliases: _aliases, ...prefill } = (!existing && known) || {
    aliases: [],
  }
  const now = new Date().toISOString()
  const profile = {
    ...prefill,
    ...existing,
    ...withoutUndefined(input),
    kind: input.kind,
    id,
    name: existing?.name ?? known?.name ?? input.name,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  } as EquipmentProfile
  upsertEquipmentProfile(profile)
  emitMixingEvent({ type: 'equipment' })
  return profile
}

import type { StageMicInput } from './inputTypes'
import { MixingInputError } from '../console/mixingErrors'
import { findMicProfile } from '../equipment'

/** A mic linked to a library model or profile takes its model name, type and pattern unless they are given too. */
export function withProfileFields(input: StageMicInput): StageMicInput {
  if (!input.profileId) return input
  const profile = findMicProfile(input.profileId)
  if (!profile)
    throw new MixingInputError(
      `No mic "${input.profileId}" in the mic library or the equipment profiles (equipment_mic_library)`,
    )
  return {
    ...input,
    profileId: profile.id,
    model: input.model ?? profile.model ?? profile.name,
    ...(input.micType === undefined &&
      profile.micType && { micType: profile.micType }),
    ...(input.pattern === undefined &&
      profile.pattern && { pattern: profile.pattern }),
  }
}

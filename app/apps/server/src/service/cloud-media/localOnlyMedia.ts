import type { LocalOnlyReason } from './types'

/** Files the church's storage refused this run, by id, and why. */
const refused = new Map<string, LocalOnlyReason>()

/** Why a file stays on this computer only, if the service refused it. */
export const localOnlyReason = (id: string) => refused.get(id) ?? null

export function markLocalOnly(id: string, reason: LocalOnlyReason | null) {
  if (reason) refused.set(id, reason)
  else refused.delete(id)
}

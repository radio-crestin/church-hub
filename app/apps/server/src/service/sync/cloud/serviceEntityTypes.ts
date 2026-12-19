import type { SyncEntityType } from '../../../db/schema/sync'

/**
 * Types newer than some sync services: an older one refuses a whole batch
 * with a type it doesn't know, so these go only to a service that names
 * them (`X-Sync-Entity-Types` on its answers). Until then they stay queued.
 */
export const LATER_ENTITY_TYPES: SyncEntityType[] = [
  'chord_version',
  'user_chord_choice',
]

/** The types each service named, by its base address. */
const namedTypes = new Map<string, Set<string>>()

const baseOf = (serviceUrl: string) => serviceUrl.replace(/\/+$/, '')

/** Keeps the types a service's answer named (none: an older service). */
export function noteServiceEntityTypes(
  serviceUrl: string,
  header: string | null,
): void {
  if (header === null) return
  namedTypes.set(baseOf(serviceUrl), new Set(header.split(',')))
}

/** The later types this service hasn't named yet: they wait. */
export function typesHeldBack(serviceUrl: string): SyncEntityType[] {
  const named = namedTypes.get(baseOf(serviceUrl))
  return LATER_ENTITY_TYPES.filter((type) => !named?.has(type))
}

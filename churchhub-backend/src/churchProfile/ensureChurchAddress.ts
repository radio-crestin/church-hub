import type { ChurchState, SyncStore } from '../sync/state/ChurchState'
import type { ChurchVersion } from '../sync/state/readChurch'
import { updateChurch } from '../sync/state/updateChurch'
import { churchAddress } from './churchAddress'
import { claimAutoSlug } from './claimAutoSlug'
import { releaseSlug } from './claimSlug'

/** The name of the church's PC: its host name, else the server device's. */
function pcName(state: ChurchState): string {
  const server = state.devices.find((device) => device.isServer)
  return server?.installationName ?? server?.name ?? ''
}

/**
 * The church's address, given now to a church registered before every
 * church had one: a slug from its PC's name, claimed unlisted. Returns the
 * church as it is after any write.
 */
export async function ensureChurchAddress(
  store: SyncStore,
  church: ChurchVersion
): Promise<{ church: ChurchVersion; slug: string }> {
  const current = churchAddress(church.state)
  if (current) return { church, slug: current }
  const slug = await claimAutoSlug(store, church.state.id, pcName(church.state))
  const saved = await updateChurch(
    store,
    church.state.id,
    async (state) =>
      churchAddress(state) ? null : { next: { ...state, autoSlug: slug }, result: slug },
    church
  )
  const kept = churchAddress(saved.state) as string
  // Another call gave it one meanwhile: that one stands.
  if (kept !== slug) await releaseSlug(store, slug)
  return { church: { state: saved.state, etag: saved.etag }, slug: kept }
}

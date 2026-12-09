import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { claimSlug } from './claimSlug'
import { pcNameSlug } from './pcNameSlug'
import { slugCandidates } from './slugCandidates'

/**
 * The first free slug from the church PC's name, claimed unlisted: the
 * church's address until it is named (`iosif-laptop`, `adunare-2`,
 * `biserica-2`…).
 */
export async function claimAutoSlug(
  store: SyncStore,
  churchId: string,
  pcName: string
): Promise<string> {
  for (const slug of slugCandidates(pcNameSlug(pcName), '')) {
    const claim = await claimSlug(store, slug, churchId, { unlisted: true })
    if (claim !== 'taken') return slug
  }
  throw new SyncError(503, 'busy', 'No free address found, try again')
}

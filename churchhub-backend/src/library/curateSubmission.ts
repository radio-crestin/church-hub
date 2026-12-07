import type { SyncStore } from '../sync/state/ChurchState'
import { decideSubmission } from './decideSubmission'
import type { Curation } from './parseCuration'
import { publishCuratedSong } from './publishCuratedSong'
import { readSubmission } from './readSubmission'
import { toLibrarySongInput } from './toLibrarySongInput'
import type { DecidedSubmission } from './types'

/**
 * A curator's decision, carried out by the service itself. Approved: the
 * song is published as a new library song. Merged: as the new version of
 * the chosen one. Rejected: nothing is published. Then it is recorded
 * (decideSubmission), the way a curator's PC used to.
 */
export async function curateSubmission(
  store: SyncStore,
  id: string,
  curation: Curation,
  curatorEmail: string
): Promise<DecidedSubmission> {
  if (curation.decision === 'rejected') {
    return decideSubmission(store, id, curation, curatorEmail)
  }
  const submission = await readSubmission(store.states, id)
  const merged = curation.decision === 'merged'
  const librarySongId = merged ? curation.librarySongId : crypto.randomUUID()
  await publishCuratedSong(
    store.bucket,
    toLibrarySongInput(librarySongId, submission.xml),
    merged
  )
  return decideSubmission(
    store,
    id,
    { decision: curation.decision, librarySongId },
    curatorEmail
  )
}

import type { CloudIdentity } from './cloudIdentityStore'
import type { ChangeNotice } from './committedChanges'
import type { ObjectRef } from './objectRef'
import { readGzip } from './readGzip'
import type { Segment } from './types'
import { createLogger } from '../../../utils/logger'

const logger = createLogger('sync')

/**
 * The segment another device announced, when it is the very next write
 * after this server's seq (else head.json says what to read); null when
 * it isn't, or can't be read as announced (the path moved, a peer named
 * the wrong one): the usual read then finds what changed.
 */
export async function readNoticedSegment(
  identity: CloudIdentity,
  notice: ChangeNotice | null,
): Promise<(ObjectRef & { segment: Segment }) | null> {
  const ref = notice?.segment
  if (!ref || notice.prevSeq !== identity.seq) return null
  const segment = await readGzip<Segment>(`${identity.readUrl}/${ref.key}`)
    .then((read) => (read.seq === ref.seq ? read : null))
    .catch((error) => {
      logger.debug(`Announced segment not read: ${error}`)
      return null
    })
  return segment && { ...ref, segment }
}

import type { CloudIdentity } from './cloudIdentityStore'
import type { ChangeNotice } from './committedChanges'
import type { ObjectRef } from './objectRef'
import { readGzip } from './readGzip'
import { RoundTooLarge } from './round/RoundTooLarge'
import type { Segment } from './types'
import { createLogger } from '../../../utils/logger'

const logger = createLogger('sync')

/**
 * The segment another device announced, when it is the very next write
 * after this server's seq: it follows this seq, and takes the seq after
 * it (else head.json says what to read). Null when it isn't, or can't be
 * read as announced (the path moved, a peer named the wrong one): the
 * usual read then finds what changed. Never one further on, which would
 * skip the writes between.
 */
export async function readNoticedSegment(
  identity: CloudIdentity,
  notice: ChangeNotice | null,
  maxBytes?: number,
): Promise<(ObjectRef & { segment: Segment }) | null> {
  const ref = notice?.segment
  const next = identity.seq + 1
  if (!ref || notice.prevSeq !== identity.seq || notice.seq !== next)
    return null
  if (ref.seq !== next) return null
  const segment = await readGzip<Segment>(identity.readUrl, ref.key, maxBytes)
    .then((read) => (read.seq === ref.seq ? read : null))
    .catch((error) => {
      if (error instanceof RoundTooLarge) throw error
      logger.debug(`Announced segment not read: ${error}`)
      return null
    })
  return segment && { ...ref, segment }
}

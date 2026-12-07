import { parseDecision } from './parseDecision'

/** What a curator decides in the admin panel; the service publishes it. */
export type Curation =
  | { decision: 'approved' }
  | { decision: 'merged'; librarySongId: string }
  | { decision: 'rejected'; reason: string | null }

/**
 * A curation from the request body: approved needs no song (a new one is
 * made), merged names the library song, rejected may give a reason; 400
 * otherwise.
 */
export function parseCuration(body: unknown): Curation {
  if ((body as { decision?: unknown } | null)?.decision === 'approved') {
    return { decision: 'approved' }
  }
  return parseDecision(body) as Curation
}

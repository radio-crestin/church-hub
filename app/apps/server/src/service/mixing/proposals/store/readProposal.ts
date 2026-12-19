import { eq } from 'drizzle-orm'

import { toProposal } from './toProposal'
import { getDatabase } from '../../../../db'
import { mixingProposals } from '../../../../db/schema'
import { MixingNotFoundError } from '../../console/mixingErrors'
import type { MixProposal } from '../types'

/** One proposal; throws MixingNotFoundError when there is none by that id. */
export function readProposal(id: string): MixProposal {
  const row = getDatabase()
    .select()
    .from(mixingProposals)
    .where(eq(mixingProposals.id, id))
    .get()
  if (!row) throw new MixingNotFoundError('No such proposal')
  return toProposal(row)
}

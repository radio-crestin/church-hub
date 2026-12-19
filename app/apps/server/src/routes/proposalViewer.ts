import { requirePermission } from '../middleware/permissions'
import type { RequestContext } from '../middleware/types'
import type { ProposalViewer } from '../service/proposals'

/** The caller, as the proposals see them: who they are and what they may. */
export function proposalViewer(context: RequestContext): ProposalViewer {
  return {
    userId: context.userId,
    can: (permission) => requirePermission(permission)(context) === null,
  }
}

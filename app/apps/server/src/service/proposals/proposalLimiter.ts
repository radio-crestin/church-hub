import { PROPOSAL_RATE_LIMIT, PROPOSAL_RATE_WINDOW_MS } from './types'
import { createFailureLimiter } from '../../utils/createFailureLimiter'

/** The proposals each person sent lately, by user id: a cap against spam. */
export const proposalLimiter = createFailureLimiter(
  PROPOSAL_RATE_LIMIT,
  PROPOSAL_RATE_WINDOW_MS,
)

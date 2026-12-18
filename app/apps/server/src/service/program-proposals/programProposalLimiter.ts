import { createFailureLimiter } from '../../utils/createFailureLimiter'

/** Program proposals each person sent lately, by user id: 20 in 10 minutes. */
export const programProposalLimiter = createFailureLimiter(20, 10 * 60 * 1000)

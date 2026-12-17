/** The proposals list: the `proposals_changed` ping re-reads it. */
export const PROPOSALS_KEY = ['proposals'] as const

/** Sending a proposal: the header's Propose button shows it while it goes. */
export const CREATE_PROPOSAL_KEY = ['proposals', 'create'] as const

import type { Permission } from '../users'

/** Proposes a change to a program; needs `programs.view` too. */
export const PROPOSE_CHANGE: Permission = 'programs.propose'

/** Approves or rejects the proposed changes, applying the approved ones. */
export const APPROVE: Permission = 'programs.approve'

/** Sees the programs the proposals are about. */
export const VIEW_PROGRAMS: Permission = 'programs.view'

/** Every Mixing query starts with this key: a `mixing_changed` ping re-fetches them all. */
export const MIXING_QUERY_KEY = ['mixing'] as const

export const MIXING_STATUS_QUERY_KEY = ['mixing', 'status'] as const

export const MIX_STATE_QUERY_KEY = ['mixing', 'state'] as const

export const MIX_CHANGES_QUERY_KEY = ['mixing', 'changes'] as const

export const MIX_LOCKS_QUERY_KEY = ['mixing', 'locks'] as const

/** Changes read per page of the Changes drawer. */
export const CHANGES_PAGE_SIZE = 50

/** The fader's range in dB: -90 is -∞ (off), +10 the top of the travel. */
export const MIN_DB = -90
export const MAX_DB = 10

const BASE =
  'inline-flex h-11 items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 md:h-8'

/** A row's actions: 44px to touch on a phone, 32px on a desktop. */
export const PRIMARY_ACTION = `${BASE} bg-primary text-white hover:bg-primary/90`
export const SECONDARY_ACTION = `${BASE} bg-field text-fg hover:bg-hover`
export const QUIET_ACTION = `${BASE} text-fg-label hover:bg-hover hover:text-fg`

import type { KeptPage } from '../types'

/** The page on screen: until the next one can be drawn, the one being left. */
export const shownPage: { current: KeptPage | null } = { current: null }

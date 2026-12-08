import type { ChurchState } from '../sync/state/ChurchState'

/**
 * The church's address on the web app (`/<slug>/…`): its page's slug once
 * named, else the one from its PC's name; null before it got one.
 */
export const churchAddress = (state: ChurchState): string | null =>
  state.profile?.slug ?? state.autoSlug ?? null

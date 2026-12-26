import { feedStates } from './feedStates'

/** Whether something reads the broadcast mix's feed now: with OBS as its output, OBS plays it. */
export const mixIsHeard = (): boolean =>
  feedStates().some((feed) => feed.id === 'mix' && feed.state === 'connected')

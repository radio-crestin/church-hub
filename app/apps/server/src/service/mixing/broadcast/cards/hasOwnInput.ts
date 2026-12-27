import type { BroadcastConfig } from '../types'

/** The mix has a channel on a sound input of this computer's own, so it can run without a console. */
export const hasOwnInput = ({ channels }: BroadcastConfig): boolean =>
  channels.some((channel) => channel.device)

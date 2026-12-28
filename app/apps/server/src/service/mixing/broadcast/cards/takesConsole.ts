import type { BroadcastConfig } from '../types'

/** A mix with a channel on the console's USB inputs, or with no channel yet: those come from the console unless said otherwise. */
export const takesConsole = ({ channels }: BroadcastConfig): boolean =>
  channels.length === 0 || channels.some((channel) => !channel.device)

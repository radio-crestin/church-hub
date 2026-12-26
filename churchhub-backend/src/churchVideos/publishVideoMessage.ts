import type { SharedScreenHub } from '../sharedScreens/types'
import type { VideoMessage } from './types'

/** Tells the pages open on `channel`, on every replica. Without a hub (the Worker) nobody is listening. */
export async function publishVideoMessage(
  hub: SharedScreenHub | undefined,
  channel: string,
  message: VideoMessage
): Promise<void> {
  await hub?.publish(channel, JSON.stringify(message))
}

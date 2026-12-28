import type { BroadcastStatus } from '../types'

/** Whether no sound comes now from the sound card the channel at `index` takes its input from. */
export function isInputLost(
  status: BroadcastStatus | undefined,
  index: number,
): boolean {
  if (status?.problem === 'streamLost') return true
  const card = status?.cards?.[status.channels?.[index]?.card ?? -1]
  return card !== undefined && card.state !== 'running'
}

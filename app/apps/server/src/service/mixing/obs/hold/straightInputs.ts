import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { liveRun, syncState } from '../run/syncState'

/** The inputs OBS plays the mixer's card with by itself: those kept in sync, and those a camera test hears now. */
export function straightInputs(): string[] {
  const run = liveRun()
  const tested = [run?.audio, run?.other].filter(
    (sound) => sound?.delayMs !== undefined,
  )
  const names = [...(syncState().sounds ?? []), ...tested].map(
    (sound) => sound?.name,
  )
  return [...new Set(names)].filter(
    (name): name is string => name !== undefined && name !== OBS_FEED,
  )
}

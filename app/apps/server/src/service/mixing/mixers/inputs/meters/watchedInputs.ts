/** The sound inputs whose levels the audio process sends now: each device's key in the frames, and why one can't be heard. */
let watched = new Map<string, string>()
let failed: Record<string, string> = {}

export const watchedInputs = (): ReadonlyMap<string, string> => watched

export function setWatchedInputs(next: Map<string, string>): void {
  watched = next
  failed = {}
}

/** Whether the audio process couldn't open this device to listen to it. */
export const isInputFailed = (deviceId: string): boolean => deviceId in failed

/** Keeps which devices can't be opened; true when that changed. */
export function setFailedInputs(next: Record<string, string>): boolean {
  if (Object.keys(next).sort().join() === Object.keys(failed).sort().join())
    return false
  failed = next
  return true
}

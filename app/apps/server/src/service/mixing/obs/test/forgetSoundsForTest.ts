import { saveSyncState, syncState } from '../run/syncState'

/** As on a computer where no sound of OBS was ever lined up with the cameras. */
export function forgetSoundsForTest(): void {
  syncState().sounds = []
  saveSyncState()
}

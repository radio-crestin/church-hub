import { readSceneRows } from './readSceneRows'
import { obsConnection } from '../../livestream/obs/websocket-client'
import { automationsLogger } from '../logger'

/** OBS's own list; null while OBS isn't there to tell. */
async function scenesInObs(): Promise<string[] | null> {
  if (!obsConnection.isConnected()) return null
  try {
    return (await obsConnection.getSceneList()).map((one) => one.sceneName)
  } catch (error) {
    automationsLogger.warning(`OBS did not tell its scenes: ${error}`)
    return null
  }
}

/**
 * The scenes that can come on, by their names in OBS: those OBS has now, as
 * Church Hub keeps a scene it once knew after OBS renames or deletes it.
 * Without OBS, those Church Hub knows (a church may have scenes with no OBS).
 */
export async function knownScenes(): Promise<Set<string>> {
  const inObs = await scenesInObs()
  return new Set(inObs ?? readSceneRows().map(({ name }) => name))
}

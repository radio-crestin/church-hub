import { waitForMixerChange } from './waitForMixerChange'
import { readMixState } from '../console/consoleConnection'
import { sceneChangesSince, sceneVersion } from '../console/sceneVersions'
import type { MixState, MixStrip } from '../types'

function allStrips(state: MixState): MixStrip[] {
  return [
    ...state.channels,
    ...state.returns,
    ...state.buses,
    ...state.fxSends,
    ...state.matrices,
    ...state.extraMains,
    ...state.dcas,
    state.main,
  ]
}

/**
 * The console changes made after the version `since` (osc_get_scene's or an
 * earlier watch's): at once when there are some, else after the next change
 * or `waitMs`. `full` means `strips` is every strip (the version is too old).
 * AI Mixing: osc_watch_scene's `since`.
 */
export async function watchSceneSince(
  since: number,
  waitMs: number,
): Promise<{
  version: number
  full: boolean
  strips: MixStrip[]
  targets: string[]
}> {
  if (sceneVersion() <= since) await waitForMixerChange(waitMs)
  const changes = sceneChangesSince(since)
  if (changes.version === since && !changes.full) {
    return { version: since, full: false, strips: [], targets: [] }
  }
  const strips = allStrips(readMixState())
  const wanted = new Set(changes.stripIds)
  return {
    version: changes.version,
    full: changes.full,
    strips: changes.full ? strips : strips.filter((s) => wanted.has(s.id)),
    targets: changes.targets,
  }
}

import { mixScope } from '../console/mixScope'
import { mixParamAddress } from '../console/mixValueAddress'
import { sceneFamily } from '../scenes/sceneFamily'
import type { MixDiffEntry } from '../scenes/types'
import type { ConsoleKind } from '../types'

/**
 * The log's net changes with each one's console address and, for setup
 * (routing, +48V, the console's settings), its kind: by the same rule as a
 * scene's (mixScope), so Back to holds what a restore holds.
 */
export function withSetupTags(
  entries: MixDiffEntry[],
  kind: ConsoleKind,
): MixDiffEntry[] {
  const family = sceneFamily(kind)
  return entries.map((entry) => {
    const address = mixParamAddress(kind, entry.target, entry.param)
    const scope = mixScope(address, family)
    return scope === 'sound' || scope === null
      ? { ...entry, address }
      : { ...entry, address, setup: scope }
  })
}

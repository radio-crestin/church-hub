import { mixParamAddress } from '../../console/mixValueAddress'
import { modelBlocks } from '../../console/modelBlocks'
import { mixerFamily } from '../../family/mixerFamily'
import type { ConsoleKind } from '../../types'
import type { MixChange } from '../types'

/**
 * Among changes being undone (oldest first), the settings made on a model that was loaded by one of them: when that
 * one is undone the model goes, and its settings with it, so they are never written onto the old model. Only a WING's:
 * an X Air's effects share their numbered settings, which the undo puts back in turn.
 */
export function goneWithModel(
  changes: MixChange[],
  kind: ConsoleKind,
): MixChange[] {
  if (mixerFamily(kind) !== 'wing') return []
  const { holdsModel, placeOf, namedModelOf } = modelBlocks(kind)
  const addressOf = ({ change: { target, param } }: MixChange) =>
    mixParamAddress(kind, target, param)
  const loaded = new Set<string>()
  return changes.filter((change) => {
    const address = addressOf(change)
    if (holdsModel(address)) {
      loaded.add(address)
      return false
    }
    if (change.resetOf !== null) return false
    const block = placeOf(address) ?? namedModelOf(address)
    return block !== null && loaded.has(block.typeAddress)
  })
}

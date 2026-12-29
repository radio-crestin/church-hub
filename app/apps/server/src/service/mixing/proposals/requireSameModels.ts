import { currentSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { mixParamAddress } from '../console/mixValueAddress'
import { modelBlocks } from '../console/modelBlocks'
import type { MixValue } from '../types'

/** Refuses a proposal for a WING whose gate, EQ, compressor or effect holds another model since: the same number is another control there. */
export function requireSameModels(changes: MixValue[]): void {
  const session = currentSession()
  if (!session) return
  const { kind } = session.address
  const addressOf = ({ target, param }: MixValue) =>
    mixParamAddress(kind, target, param)
  for (const change of changes.filter(({ setting }) => setting)) {
    const place = modelBlocks(kind).placeOf(addressOf(change))
    if (!place) continue
    const loading = changes.find((own) => addressOf(own) === place.typeAddress)
    const model = loading?.value ?? session.values.get(place.typeAddress)
    if (model !== change.setting?.model) {
      throw new MixingInputError(
        `${place.typeAddress} holds another model now than the ${change.setting?.model} this proposal is for`,
        'otherModel',
      )
    }
  }
}

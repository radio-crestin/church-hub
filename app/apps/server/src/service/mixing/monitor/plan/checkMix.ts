import { BUS_COUNT } from './busCount'
import { MixingInputError } from '../../console/mixingErrors'
import { FAMILY_NAMES } from '../../family/familyNames'
import type { RoutingKind } from '../../routing/types'
import type { MixRef } from '../types'

/** Refuses a bus the console doesn't have. */
export function checkMix(kind: RoutingKind, mix: MixRef): void {
  if (mix.kind === 'main') return
  const max = BUS_COUNT[kind]
  if (!Number.isInteger(mix.number) || mix.number < 1 || mix.number > max) {
    throw new MixingInputError(`${FAMILY_NAMES[kind]} buses are 1-${max}.`)
  }
}

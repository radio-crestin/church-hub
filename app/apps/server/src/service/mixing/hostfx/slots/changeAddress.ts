import { connectedSession } from '../../console/consoleConnection'
import { mixParamAddress } from '../../console/mixValueAddress'
import type { MixValue } from '../../types'

/** The OSC address a logged change wrote on the connected console. */
export function changeAddress(change: MixValue): string {
  return mixParamAddress(
    connectedSession().address.kind,
    change.target,
    change.param,
  )
}

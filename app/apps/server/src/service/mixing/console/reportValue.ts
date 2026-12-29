import type { ParameterValue } from '@church-hub/mixer-osc'

import { parameterMeta } from './consoleParameters'
import { type ConsoleSession, recordValue } from './consoleSession'
import { emitConsoleValue } from './consoleValueListeners'
import { isMixParameter } from './isMixParameter'
import { knownValue } from './knownValue'
import { mixParamOfAddress } from './mixParamOfAddress'
import { emitOutsideChange } from './outsideChanges'
import { mixerFamily } from '../family/mixerFamily'

/**
 * A value the console reported (/xremote): stored, and passed on as an
 * outside change when it is part of the mix and Church Hub didn't just
 * write it.
 */
export function reportValue(session: ConsoleSession, reported: ParameterValue) {
  const before = knownValue(session, reported.address) ?? null
  recordValue(session, reported)
  if (before === reported.value) return
  const own = session.ownWrites.isOwn(reported.address, reported.value)
  emitConsoleValue({ address: reported.address, value: reported.value, own })
  if (own) return
  const meta = parameterMeta(session.address.kind, reported.address)
  if (
    !isMixParameter(reported.address, meta, mixerFamily(session.address.kind))
  ) {
    return
  }
  emitOutsideChange({
    ...mixParamOfAddress(reported.address),
    address: reported.address,
    meta,
    before,
    value: reported.value,
  })
}

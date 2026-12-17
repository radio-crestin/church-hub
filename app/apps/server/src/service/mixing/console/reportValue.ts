import type { ParameterValue } from '@church-hub/mixer-osc'

import { parameterMeta } from './consoleParameters'
import { type ConsoleSession, recordValue } from './consoleSession'
import { mixParamOfAddress } from './mixParamOfAddress'
import { emitOutsideChange } from './outsideChanges'

/**
 * A value the console reported (/xremote): stored, and passed on as an
 * outside change when Church Hub didn't just write it.
 */
export function reportValue(session: ConsoleSession, reported: ParameterValue) {
  const before = session.values.get(reported.address) ?? null
  recordValue(session, reported)
  if (before === reported.value) return
  if (session.ownWrites.isOwn(reported.address, reported.value)) return
  emitOutsideChange({
    ...mixParamOfAddress(reported.address),
    address: reported.address,
    meta: parameterMeta(session.address.kind, reported.address),
    before,
    value: reported.value,
  })
}

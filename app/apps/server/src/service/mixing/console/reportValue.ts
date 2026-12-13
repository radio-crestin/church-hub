import type { ParameterValue } from '@church-hub/mixer-osc'

import { type ConsoleSession, recordValue } from './consoleSession'
import { mixParamOfAddress } from './mixParamOfAddress'
import { emitOutsideChange } from './outsideChanges'

/**
 * A value the console reported (/xremote): stored, and passed on as an
 * outside change when it is a mix parameter Church Hub didn't just write.
 */
export function reportValue(session: ConsoleSession, reported: ParameterValue) {
  const before = session.values.get(reported.address) ?? null
  recordValue(session, reported)
  const param = mixParamOfAddress(reported.address)
  if (!param || before === reported.value) return
  if (session.ownWrites.isOwn(reported.address, reported.value)) return
  emitOutsideChange({
    ...param,
    address: reported.address,
    before,
    value: reported.value,
  })
}

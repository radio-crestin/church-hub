import type { ParameterValue } from '@church-hub/mixer-osc'

import { consoleParameters } from './consoleParameters'
import { type ConsoleSession, recordValue } from './consoleSession'
import { emitOutsideChange } from './outsideChanges'
import { settingOfAddress } from './settingOfAddress'

/**
 * A value the console reported (/xremote): stored, and passed on as an
 * outside change when it is a mix parameter or setting Church Hub didn't
 * just write.
 */
export function reportValue(session: ConsoleSession, reported: ParameterValue) {
  const before = session.values.get(reported.address) ?? null
  recordValue(session, reported)
  const { kind } = session.address
  if (!consoleParameters(kind).has(reported.address)) return
  if (before === reported.value) return
  const param = settingOfAddress(kind, reported.address)
  if (session.ownWrites.isOwn(reported.address, reported.value)) return
  emitOutsideChange({
    ...param,
    address: reported.address,
    before,
    value: reported.value,
  })
}

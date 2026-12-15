import type { ParameterMetadata } from '@church-hub/mixer-osc'

import { connectedSession } from './consoleConnection'
import { consoleParameters } from './consoleParameters'
import { currentValue } from './currentValue'
import { fromConsoleValue } from './fromConsoleValue'
import { MixingInputError } from './mixingErrors'
import type { MixParam } from './mixParamOfAddress'
import { type SettingAccess, settingAccess } from './settingAccess'
import { settingOfAddress } from './settingOfAddress'
import type { MixParamValue } from '../types'

/** A setting of the console as Mixing shows it: what it is, how it is set, and what the console has now. */
export interface ConsoleSetting
  extends MixParam,
    Pick<ParameterMetadata, 'address' | 'description' | 'type' | 'unit'> {
  value: MixParamValue
  /** Who may set it (settingAccess). */
  access: SettingAccess
}

const PREFIX = /^[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)*$/i
/** Asked at once, as osc-mcp does: a real console answers them in one round trip. */
const BATCH = 16
/** More than a strip's or an effect's settings: ask for a smaller part. */
const MAX_SETTINGS = 400

function settingsUnder(prefix: string, table: Map<string, ParameterMetadata>) {
  if (!PREFIX.test(prefix)) {
    throw new MixingInputError('`prefix` is a path: `ch/01`, `fx/1`, `dca`')
  }
  const params = [...table.values()].filter((param) =>
    param.address.startsWith(`/${prefix}/`),
  )
  if (params.length > MAX_SETTINGS) {
    throw new MixingInputError(
      `${prefix} has ${params.length} settings: ask for a part of it`,
    )
  }
  return params
}

/**
 * Every setting under a path of the connected console (a strip `ch/01`, an
 * effect `fx/1`, the DCAs `dca`), each with its mix parameter and the value
 * the console has now. Throws MixingNotConnectedError, or MixingInputError
 * for a path that isn't one.
 */
export async function readConsoleSettings(
  prefix: string,
): Promise<ConsoleSetting[]> {
  const session = connectedSession()
  const { kind } = session.address
  const params = settingsUnder(prefix, consoleParameters(kind))
  const settings: ConsoleSetting[] = []
  for (let i = 0; i < params.length; i += BATCH) {
    const batch = params.slice(i, i + BATCH)
    const values = await Promise.all(
      batch.map((param) => currentValue(session, param.address)),
    )
    batch.forEach(({ address, description, type, unit }, j) => {
      const mixParam = settingOfAddress(kind, address)
      settings.push({
        ...mixParam,
        address,
        description,
        type,
        unit,
        value: fromConsoleValue(mixParam.param, values[j] as string | number),
        access: settingAccess(mixParam),
      })
    })
  }
  return settings
}

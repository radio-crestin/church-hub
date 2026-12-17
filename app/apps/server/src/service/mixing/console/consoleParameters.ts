import {
  type ParameterMetadata,
  X32Driver,
  XairDriver,
} from '@church-hub/mixer-osc'

import type { ConsoleKind } from '../types'

const tables = new Map<ConsoleKind, Map<string, ParameterMetadata>>()

/**
 * A setting Mixing may write and keep in a mix: not one the console only
 * reports, not a command (a snapshot load, a reset: they need a person's
 * explicit confirmation), and not the console's own status and preferences
 * (`/-stat`, `/-prefs`, `/-action`, `/-snap`: solo, the recorder, network).
 */
const isMixSetting = (param: ParameterMetadata) =>
  !param.readonly && !param.confirm && !param.address.startsWith('/-')

function buildTable(kind: ConsoleKind): Map<string, ParameterMetadata> {
  const driver = kind === 'xair' ? new XairDriver() : new X32Driver()
  return new Map(
    driver
      .listParameters()
      .filter(isMixSetting)
      .map((param) => [param.address, param]),
  )
}

/** Every setting of this kind of console Mixing may write, by OSC address (the practice mixer is an X32). */
export function consoleParameters(
  kind: ConsoleKind,
): Map<string, ParameterMetadata> {
  let table = tables.get(kind)
  if (!table) {
    table = buildTable(kind)
    tables.set(kind, table)
  }
  return table
}

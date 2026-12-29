import { getMixingStatus, readMixState } from '../console/consoleConnection'
import { getActiveConsole } from '../tools/getActiveConsole'
import type { MixStrip } from '../types'

const row = (label: string, strips: MixStrip[]) => {
  const named = strips.filter((strip) => strip.name.trim() !== '')
  return (
    named.length > 0 &&
    `- ${label}: ${named.map((s) => `${s.number} ${s.name}`).join(', ')}`
  )
}

/** "Layout": the strips' names as the console has them now, when it is the connected one. */
export function consoleLayout(consoleId: string): string {
  const connected =
    getActiveConsole().console?.id === consoleId &&
    getMixingStatus().state === 'connected'
  if (!connected) {
    return 'Read while this console is connected: device_memory_get then lists its channel, bus and DCA names.'
  }
  const state = readMixState()
  return [
    'As the console has it now.',
    '',
    row('Channels', state.channels),
    row(
      'Aux inputs',
      state.returns.filter((s) => s.kind === 'auxin'),
    ),
    row(
      'FX returns',
      state.returns.filter((s) => s.kind === 'fxreturn'),
    ),
    row('Buses', state.buses),
    row('FX sends', state.fxSends),
    row('Matrices', state.matrices),
    row('Main 2-4', state.extraMains),
    row('DCAs', state.dcas),
  ]
    .filter((line) => typeof line === 'string')
    .join('\n')
    .trim()
}

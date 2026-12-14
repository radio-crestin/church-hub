import { channelId, consoleLayout, stripAddresses } from './consoleLayout'
import { MixingInputError } from './mixingErrors'
import type { ConsoleKind, MixTarget, MixValue } from '../types'

const MIN_DB = -90
const MAX_DB = 10

function checkRange(what: string, n: number, max: number) {
  if (!Number.isInteger(n) || n < 1 || n > max) {
    throw new MixingInputError(`${what} ${n} is not on this mixer (1-${max})`)
  }
}

function stripIdOf(
  kind: ConsoleKind,
  target: Exclude<MixTarget, { kind: 'send' }>,
): string {
  const layout = consoleLayout(kind)
  if (target.kind === 'main') return layout.mainId
  if (target.kind === 'bus') {
    checkRange('Bus', target.number, layout.buses)
    return layout.busId(target.number)
  }
  checkRange('Channel', target.number, layout.channels)
  return channelId(target.number)
}

/** The OSC address a mix value writes on this console; throws MixingInputError for what the console doesn't have. */
export function mixValueAddress(kind: ConsoleKind, value: MixValue): string {
  const layout = consoleLayout(kind)
  if (value.param === 'level') {
    const db = value.value
    if (!Number.isFinite(db) || db < MIN_DB || db > MAX_DB) {
      throw new MixingInputError(
        `Level ${db} dB is out of range (${MIN_DB} to ${MAX_DB})`,
      )
    }
  }
  const { target } = value
  if (target.kind === 'send') {
    checkRange('Channel', target.channel, layout.channels)
    checkRange('Bus', target.bus, layout.buses)
    if (value.param === 'on' && kind === 'xair') {
      throw new MixingInputError('X Air sends have no on switch: set a level')
    }
    const send = `/${channelId(target.channel)}/mix/${String(target.bus).padStart(2, '0')}`
    return value.param === 'on' ? `${send}/on` : `${send}/level`
  }
  const id = stripIdOf(kind, target)
  return stripAddresses(id)[value.param]
}

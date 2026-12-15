import { channelId, consoleLayout, stripAddresses } from './consoleLayout'
import { consoleParameters } from './consoleParameters'
import { MixingInputError } from './mixingErrors'
import type { ConsoleKind, MixTarget, MixValue } from '../types'

/** A fader's range in dB (-90 is -∞). */
export const MIN_DB = -90
export const MAX_DB = 10

function checkRange(what: string, n: number, max: number) {
  if (!Number.isInteger(n) || n < 1 || n > max) {
    throw new MixingInputError(`${what} ${n} is not on this mixer (1-${max})`)
  }
}

function stripIdOf(
  kind: ConsoleKind,
  target: Exclude<MixTarget, { kind: 'send' } | { kind: 'console' }>,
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

/** A setting's address, when the console's parameter table has it as a setting Mixing may write. */
function settingAddress(
  kind: ConsoleKind,
  target: MixTarget,
  path: string,
): string {
  if (target.kind === 'send') {
    throw new MixingInputError(
      'A send sets only `on` or `level`: set its other settings on the channel',
    )
  }
  const address =
    target.kind === 'console'
      ? `/${path}`
      : `/${stripIdOf(kind, target)}/${path}`
  if (!consoleParameters(kind).has(address)) {
    throw new MixingInputError(`${address} is not a setting of this mixer`)
  }
  return address
}

/** The OSC address a mix value writes on this console; throws MixingInputError for what the console doesn't have. */
export function mixValueAddress(kind: ConsoleKind, value: MixValue): string {
  if (value.param !== 'on' && value.param !== 'level') {
    return settingAddress(kind, value.target, value.param)
  }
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
  if (target.kind === 'console') {
    throw new MixingInputError('The console target sets only settings')
  }
  if (target.kind === 'send') {
    checkRange('Channel', target.channel, layout.channels)
    checkRange('Send', target.bus, layout.sends)
    if (value.param === 'on' && kind === 'xair') {
      throw new MixingInputError('X Air sends have no on switch: set a level')
    }
    const send = `/${channelId(target.channel)}/mix/${String(target.bus).padStart(2, '0')}`
    return value.param === 'on' ? `${send}/on` : `${send}/level`
  }
  const id = stripIdOf(kind, target)
  return stripAddresses(id)[value.param]
}

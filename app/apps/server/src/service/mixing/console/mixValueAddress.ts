import { consoleLayout, stripAddresses } from './consoleLayout'
import { parameterMeta } from './consoleParameters'
import { MixingInputError } from './mixingErrors'
import type { ConsoleKind, MixParam, MixTarget, StripTarget } from '../types'

const LABELS: Record<string, string> = {
  channel: 'Channel',
  auxin: 'Aux in',
  fxreturn: 'FX return',
  bus: 'Bus',
  fxsend: 'FX send',
  matrix: 'Matrix',
  extramain: 'Main',
  dca: 'DCA',
  fx: 'Effect',
}

function checkRange(what: string, n: number, count: number, first = 1) {
  const last = first + count - 1
  if (!Number.isInteger(n) || n < first || n > last) {
    throw new MixingInputError(
      count === 0
        ? `This mixer has no ${what.toLowerCase()}`
        : `${what} ${n} is not on this mixer (${first}-${last})`,
    )
  }
}

/** A strip's path on this console (`ch/01`, `lr`); throws MixingInputError for a strip it doesn't have. */
export function stripPath(kind: ConsoleKind, target: StripTarget): string {
  const layout = consoleLayout(kind)
  if (target.kind !== 'main') {
    checkRange(
      LABELS[target.kind] ?? target.kind,
      target.number,
      layout.counts[target.kind],
      layout.first?.[target.kind],
    )
  }
  return layout.stripId(target)
}

function stripParamAddress(
  kind: ConsoleKind,
  target: StripTarget,
  param: MixParam,
): string {
  const id = stripPath(kind, target)
  const named = stripAddresses({ id, kind: target.kind }) as Record<
    string,
    string
  >
  if (
    param in named &&
    param !== 'pan' &&
    param !== 'dcas' &&
    param !== 'muteGroups'
  ) {
    return named[param] as string
  }
  return `/${id}/${param}`
}

function rawAddress(
  kind: ConsoleKind,
  target: MixTarget,
  param: MixParam,
): string {
  const layout = consoleLayout(kind)
  switch (target.kind) {
    case 'console':
      return param
    case 'send': {
      checkRange('Channel', target.channel, layout.counts.channel)
      checkRange('Bus', target.bus, layout.sends)
      const channel = layout.stripId({
        kind: 'channel',
        number: target.channel,
      })
      return `/${channel}/mix/${String(target.bus).padStart(2, '0')}/${param}`
    }
    case 'fx':
      checkRange('Effect', target.number, layout.fx)
      return `/fx/${target.number}/${param}`
    case 'headamp':
      return `/${layout.headampId(target.number)}/${param}`
    case 'hostfx':
      throw new MixingInputError(
        'Host FX is on the virtual mixer, not the console: host_fx_set changes it.',
      )
    case 'broadcast':
      throw new MixingInputError(
        'The broadcast mix is on the virtual mixer, not the console: the broadcast_* tools change it.',
      )
    case 'mixer':
      throw new MixingInputError(
        'A mixer itself is not a parameter of the console: device_update and device_remove change it.',
      )
    default:
      return stripParamAddress(kind, target, param)
  }
}

/**
 * The OSC address a parameter of a target has on this console; throws
 * MixingInputError for what the console doesn't have (X Air sends have no
 * on switch, an X32 has no FX sends).
 */
export function mixParamAddress(
  kind: ConsoleKind,
  target: MixTarget,
  param: MixParam,
): string {
  const address = rawAddress(kind, target, param)
  if (!parameterMeta(kind, address)) {
    throw new MixingInputError(`${address} is not a parameter of this mixer`)
  }
  return address
}

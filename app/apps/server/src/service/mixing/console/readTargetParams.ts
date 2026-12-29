import type { ParameterType } from '@church-hub/mixer-osc'

import { channelHeadamp } from './channelHeadamp'
import { connectedSession } from './consoleConnection'
import { consoleLayout } from './consoleLayout'
import { consoleParameters } from './consoleParameters'
import type { ConsoleSession } from './consoleSession'
import { knownValue } from './knownValue'
import { MixingInputError } from './mixingErrors'
import { mixParamOfAddress } from './mixParamOfAddress'
import { stripPath } from './mixValueAddress'
import { modelParamInfos } from './modelParamInfos'
import { fromConsoleValue } from './paramValue'
import { readKeepingChanges } from './readKeepingChanges'
import { readConsoleValues } from './readStripValues'
import { setupOfParam } from './setupOfParam'
import type { ConsoleKind, MixParam, MixParamValue, MixTarget } from '../types'

/** A parameter of a target as the Detail pane and the assistant read it. */
export interface MixParamInfo {
  target: MixTarget
  param: MixParam
  address: string
  /** The console's own words for it ("Channel 1 gate threshold"). */
  description: string
  type: ParameterType
  /** Empty when it has none (an effect's Size); null when the console doesn't say. */
  unit: string | null
  readonly: boolean
  /** The console's setup (setupOfParam), not its sound: only `mixing.setup` writes it, and no automation does. */
  setup?: boolean
  /** Its own starting value, where the console has one per use (an effect's settings). */
  defaultValue?: number
  /** null when the console didn't answer for it. */
  value: MixParamValue | null
}

function targetPrefix(kind: ConsoleKind, target: MixTarget): string {
  const layout = consoleLayout(kind)
  switch (target.kind) {
    case 'console':
      throw new MixingInputError('Read console parameters by section')
    case 'send': {
      const channel = stripPath(kind, {
        kind: 'channel',
        number: target.channel,
      })
      return `/${channel}/mix/${String(target.bus).padStart(2, '0')}/`
    }
    case 'fx':
      return `/fx/${target.number}/`
    case 'headamp':
      return `/${layout.headampId(target.number)}/`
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
      return `/${stripPath(kind, target)}/`
  }
}

async function prefixesOf(
  session: ConsoleSession,
  target: MixTarget,
): Promise<string[]> {
  const kind = session.address.kind
  const own = targetPrefix(kind, target)
  if (target.kind !== 'channel') return [own]
  const headamp = await channelHeadamp(session, target.number)
  if (headamp === null) return [own]
  return [own, targetPrefix(kind, { kind: 'headamp', number: headamp })]
}

/**
 * Every parameter of a strip (with its sends; a channel's with its preamp's
 * gain and phantom power), an effect, a send or a preamp, with what the
 * console has now. Values the console already reported are known; the rest
 * are read in one scene read of their nodes.
 */
export async function readTargetParams(
  target: MixTarget,
): Promise<MixParamInfo[]> {
  const session = connectedSession()
  const kind = session.address.kind
  const prefixes = await prefixesOf(session, target)
  const params = consoleParameters(kind).filter((p) =>
    prefixes.some((prefix) => p.address.startsWith(prefix)),
  )
  const missing = params
    .map((p) => p.address)
    .filter((address) => !session.values.has(address))
  if (missing.length > 0) {
    const read = await readKeepingChanges(session, () =>
      readConsoleValues(session.driver, kind, missing),
    )
    for (const [address, value] of read) session.values.set(address, value)
  }
  const infos = params.map((meta): MixParamInfo => {
    const raw = knownValue(session, meta.address)
    const named = mixParamOfAddress(meta.address)
    return {
      ...named,
      address: meta.address,
      description: meta.description,
      type: meta.type,
      unit: meta.unit ?? null,
      readonly: meta.readonly ?? false,
      setup: setupOfParam(named.target, named.param) !== null,
      value: raw === undefined ? null : fromConsoleValue(meta, raw),
    }
  })
  // A loaded model's parameters (an effect's, a WING's compressor's) are named and scaled by it.
  return modelParamInfos(infos, session)
}

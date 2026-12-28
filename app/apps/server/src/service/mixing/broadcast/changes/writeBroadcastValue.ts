import { targetPart } from './targetPart'
import type { BroadcastValue } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import type { MixParamValue } from '../../types'
import type {
  BroadcastConfig,
  BroadcastState,
  Follow,
  Insert,
  OnAir,
  Strip,
} from '../types'

const parsed = <T>(value: MixParamValue): T => JSON.parse(String(value)) as T

function refuse(change: BroadcastValue): never {
  throw new MixingInputError(
    `${change.target.label} has no "${change.param}" to set`,
  )
}

/** The card of one console (`card/<its id>`); empty: none saved. */
function writeCard(
  { card }: BroadcastState,
  { param, value }: BroadcastValue,
): void {
  const consoleId = param.slice(5)
  if (value === '') delete card.consoles[consoleId]
  else card.consoles[consoleId] = parsed(value)
}

function writeMix(draft: BroadcastState, change: BroadcastValue): void {
  const { param, value } = change
  if (param.startsWith('card/')) return writeCard(draft, change)
  switch (param) {
    case 'bufferFrames':
      draft.card.bufferFrames = Number(value)
      return
    case 'config':
      draft.config = parsed<BroadcastConfig>(value)
      return
    case 'enabled':
      draft.live.enabled = value === true
      return
    case 'onAir':
      draft.live.onAir = value as OnAir
      return
    case 'manualProfile':
      draft.live.manualProfile = value === 'auto' ? null : String(value)
      return
    case 'channels':
    case 'profiles':
    case 'rules':
    case 'detect':
    case 'output':
      Object.assign(draft.config, { [param]: parsed(value) })
      return
    default:
      refuse(change)
  }
}

function writeStrip(
  config: BroadcastConfig,
  channel: Strip,
  change: BroadcastValue,
): void {
  const { param, value } = change
  const { strip } = channel
  if (param === 'follow') {
    channel.follow = value as Follow
  } else if (param === 'group') {
    const group = config.groups.findIndex((g) => g.name === value)
    if (group < 0) throw new MixingInputError(`No group "${value}"`)
    strip.group = group
  } else if (param.startsWith('send/')) {
    const bus = config.fx.findIndex((fx) => fx.name === param.slice(5))
    if (bus < 0)
      throw new MixingInputError(`No effects bus "${param.slice(5)}"`)
    strip.sendsDb[bus] = Number(value)
  } else if (param === 'invert') {
    strip.invert = value === true
  } else if (['trimDb', 'delayMs', 'faderDb', 'pan'].includes(param)) {
    Object.assign(strip, { [param]: Number(value) })
  } else {
    refuse(change)
  }
}

function writeInsert(insert: Insert, change: BroadcastValue): void {
  const { param, value } = change
  if (param === 'bypass') insert.bypass = value === true
  else if (param === 'preset')
    insert.preset = value === '' ? null : String(value)
  else if (param.startsWith('param/'))
    insert.params[param.slice(6)] = Number(value)
  else refuse(change)
}

/** Writes one value into `draft` (a copy of the saved mix); refused when its node, insert or parameter isn't there. */
export function writeBroadcastValue(
  draft: BroadcastState,
  change: BroadcastValue,
): void {
  const { target, param, value } = change
  if (target.node === 'mix') return writeMix(draft, change)
  const part = targetPart(draft.config, target)
  if (!part)
    throw new MixingInputError(
      `${target.label} is no longer in the broadcast mix`,
    )
  if (target.insert) {
    const insert = part.inserts.find((item) => item.id === target.insert)
    if (!insert)
      throw new MixingInputError(`${target.label} is no longer in its chain`)
    return writeInsert(insert, change)
  }
  if (param === 'inserts') {
    part.inserts = parsed<Insert[]>(value)
  } else if (param === 'faderDb' && !('strip' in part)) {
    part.faderDb = Number(value)
  } else if ('strip' in part) {
    writeStrip(draft.config, part, change)
  } else {
    refuse(change)
  }
}

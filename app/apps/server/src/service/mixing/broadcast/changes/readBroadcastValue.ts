import { targetPart } from './targetPart'
import type { MixParamValue, MixValue } from '../../types'
import type { BroadcastConfig, BroadcastState, Strip } from '../types'

const json = (value: unknown) => JSON.stringify(value)

/** The mix's own values: its whole setup, its live state, its profiles, rules and output, and its sound card's. */
function mixValue(saved: BroadcastState, param: string): MixParamValue | null {
  if (param.startsWith('card/')) {
    const device = saved.card.consoles[param.slice(5)]
    return device ? json(device) : ''
  }
  switch (param) {
    case 'config':
      return json(saved.config)
    case 'enabled':
      return saved.live.enabled
    case 'onAir':
      return saved.live.onAir
    case 'manualProfile':
      return saved.live.manualProfile ?? 'auto'
    case 'bufferFrames':
      return saved.card.bufferFrames
    case 'channels':
    case 'profiles':
    case 'rules':
    case 'detect':
    case 'output':
      return json(saved.config[param])
    default:
      return null
  }
}

/** A channel's strip values; `group` and `send/<bus>` by the bus's name. */
function stripValue(
  config: BroadcastConfig,
  channel: Strip,
  param: string,
): MixParamValue | null {
  const { strip } = channel
  if (param === 'follow') return channel.follow
  if (param === 'group') return config.groups[strip.group]?.name ?? null
  if (param.startsWith('send/')) {
    const bus = config.fx.findIndex((fx) => fx.name === param.slice(5))
    return bus < 0 ? null : (strip.sendsDb[bus] ?? null)
  }
  const value = strip[param as keyof typeof strip]
  return typeof value === 'number' || typeof value === 'boolean' ? value : null
}

/**
 * What the broadcast mix has for a value, as saved (the running mix took the same): null when its node or insert
 * is gone, or the parameter isn't one it has.
 */
export function readBroadcastValue(
  saved: BroadcastState,
  {
    target,
    param,
  }: Pick<MixValue, 'param'> & {
    target: Extract<MixValue['target'], { kind: 'broadcast' }>
  },
): MixParamValue | null {
  if (target.node === 'mix') return mixValue(saved, param)
  const part = targetPart(saved.config, target)
  if (!part) return null
  if (target.insert) {
    const insert = part.inserts.find((item) => item.id === target.insert)
    if (!insert) return null
    if (param === 'bypass') return insert.bypass
    if (param === 'preset') return insert.preset ?? ''
    if (param.startsWith('param/')) return insert.params[param.slice(6)] ?? null
    return null
  }
  if (param === 'inserts') return json(part.inserts)
  if (param === 'faderDb' && !('strip' in part)) return part.faderDb
  return 'strip' in part ? stripValue(saved.config, part, param) : null
}

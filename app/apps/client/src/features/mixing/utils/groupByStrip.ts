import type { LayerValue, MixTarget, StripTarget } from '../types'

export interface StripGroup {
  /** `channel:3`, `bus:2`, `main`: a channel's sends sit under the channel. */
  id: string
  target: StripTarget
  values: LayerValue[]
}

function ownerOf(target: MixTarget): StripTarget {
  if (target.kind === 'send') return { kind: 'channel', number: target.channel }
  if (
    target.kind === 'fx' ||
    target.kind === 'headamp' ||
    target.kind === 'console' ||
    target.kind === 'hostfx' ||
    target.kind === 'broadcast' ||
    target.kind === 'mixer'
  ) {
    return { kind: 'main' }
  }
  return target
}

function groupId(target: StripTarget): string {
  return target.kind === 'main' ? 'main' : `${target.kind}:${target.number}`
}

const RANK: Record<StripTarget['kind'], number> = {
  channel: 0,
  auxin: 1,
  fxreturn: 2,
  bus: 3,
  fxsend: 4,
  matrix: 5,
  dca: 6,
  main: 7,
}

/** A layer's settings under their strip, channels first, then buses, then the main mix. */
export function groupByStrip(values: LayerValue[]): StripGroup[] {
  const groups = new Map<string, StripGroup>()
  for (const value of values) {
    const target = ownerOf(value.target)
    const id = groupId(target)
    const group = groups.get(id) ?? { id, target, values: [] }
    group.values.push(value)
    groups.set(id, group)
  }
  return [...groups.values()].sort(
    (a, b) =>
      RANK[a.target.kind] - RANK[b.target.kind] ||
      ('number' in a.target ? a.target.number : 0) -
        ('number' in b.target ? b.target.number : 0),
  )
}

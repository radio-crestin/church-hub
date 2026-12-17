import type { MixTarget, MixValue } from '../types'

export interface StripGroup {
  /** `channel:3`, `bus:2`, `main`, `console`: a channel's sends sit under the channel. */
  id: string
  target: Exclude<MixTarget, { kind: 'send' }>
  values: MixValue[]
}

function ownerOf(target: MixTarget): StripGroup['target'] {
  return target.kind === 'send'
    ? { kind: 'channel', number: target.channel }
    : target
}

function groupId(target: StripGroup['target']): string {
  return 'number' in target ? `${target.kind}:${target.number}` : target.kind
}

const RANK = { channel: 0, bus: 1, main: 2, console: 3 }

/** A layer's settings under their strip, channels first, then buses, the main mix, then the console's own. */
export function groupByStrip(values: MixValue[]): StripGroup[] {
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

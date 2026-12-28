import { MixingInputError } from '../../console/mixingErrors'
import type { BroadcastConfig, BroadcastNode, Bus, Strip } from '../types'

/** A channel, group, effects bus or the master, found by name: its kind, its name as saved and its place. */
export interface Located {
  node: 'channel' | 'group' | 'fx' | 'master'
  name: string
  index: number
}

/** Every node's name: channels, groups, effects buses, then the master. */
export const nodeNames = (config: BroadcastConfig): string[] =>
  [...config.channels, ...config.groups, ...config.fx, config.master].map(
    (node) => node.name,
  )

/** The node `at` names (a channel, group or effects bus, or "Master"), case-insensitive; refused when none is. */
export function nodeOf(config: BroadcastConfig, at: string): Located {
  const wanted = at.trim().toLowerCase()
  const find = (list: { name: string }[], node: Located['node']) => {
    const index = list.findIndex((item) => item.name.toLowerCase() === wanted)
    return index < 0 ? null : { node, name: list[index]?.name ?? at, index }
  }
  const found =
    find(config.channels, 'channel') ??
    find(config.groups, 'group') ??
    find(config.fx, 'fx') ??
    (wanted === 'master' || wanted === config.master.name.toLowerCase()
      ? { node: 'master' as const, name: config.master.name, index: 0 }
      : null)
  if (found) return found
  throw new MixingInputError(
    `No channel, group or bus "${at}" in the broadcast mix: ${nodeNames(config).join(', ')}`,
  )
}

/** The node's strip or bus in `config` (the object itself, to change in a copy). */
export function partOf(config: BroadcastConfig, at: Located): Strip | Bus {
  const part =
    at.node === 'master'
      ? config.master
      : at.node === 'channel'
        ? config.channels[at.index]
        : at.node === 'group'
          ? config.groups[at.index]
          : config.fx[at.index]
  if (!part)
    throw new MixingInputError(`"${at.name}" is no longer in the broadcast mix`)
  return part
}

/** How the engine names the node. */
export function engineNode(at: Located): BroadcastNode {
  return at.node === 'master'
    ? { kind: 'master' }
    : { kind: at.node, index: at.index }
}

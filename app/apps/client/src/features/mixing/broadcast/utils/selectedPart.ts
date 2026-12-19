import type { BroadcastConfig, BroadcastNode, Bus, Strip } from '../types'

/** The part of the setup a node names, or undefined when it is gone (a channel removed since). */
export function selectedPart(
  config: BroadcastConfig,
  node: BroadcastNode,
): Strip | Bus | undefined {
  switch (node.kind) {
    case 'master':
      return config.master
    case 'channel':
      return config.channels[node.index]
    case 'group':
      return config.groups[node.index]
    case 'fx':
      return config.fx[node.index]
  }
}

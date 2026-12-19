import type { BroadcastNode } from '../types'

/** A node's key in the broadcast meters' names: `ch:<i>`, `grp:<i>`, `fx:<i>` or `master` (as the server's). */
export function nodeKey(node: BroadcastNode): string {
  switch (node.kind) {
    case 'master':
      return 'master'
    case 'channel':
      return `ch:${node.index}`
    case 'group':
      return `grp:${node.index}`
    case 'fx':
      return `fx:${node.index}`
  }
}

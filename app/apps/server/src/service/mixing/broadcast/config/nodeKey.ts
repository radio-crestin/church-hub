import type { BroadcastNode } from '../types'

/** A node's key in meter names: `ch:<i>`, `grp:<i>`, `fx:<i>` or `master`. */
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

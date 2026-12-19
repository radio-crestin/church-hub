import { selectedPart } from './selectedPart'
import type { BroadcastConfig, BroadcastNode } from '../types'

/** A node as the broadcast tools' `at` names it: its name, or "Master". */
export function atName(config: BroadcastConfig, node: BroadcastNode): string {
  if (node.kind === 'master') return 'Master'
  return selectedPart(config, node)?.name ?? ''
}

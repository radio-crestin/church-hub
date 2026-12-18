import type { Permission } from '../../users'

/** What the agent token may do: Mixing only, nothing else in Church Hub. */
export const AGENT_PERMISSIONS: Permission[] = [
  'mixing.view',
  'mixing.control',
  'mixing.setup',
]

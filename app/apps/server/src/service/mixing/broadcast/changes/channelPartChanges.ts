import type { BroadcastValue } from './types'
import type { BroadcastTarget } from '../../types'
import type { BroadcastConfig } from '../types'

/** The parts of a setup that name channels. */
const PARTS = ['channels', 'detect', 'profiles'] as const

/** What to write for a setup whose channels changed: each part that names them is its own change, and only when it changed. */
export const channelPartChanges = (
  target: BroadcastTarget,
  before: BroadcastConfig,
  after: BroadcastConfig,
): BroadcastValue[] =>
  PARTS.flatMap((param) => {
    const value = JSON.stringify(after[param])
    return value === JSON.stringify(before[param])
      ? []
      : [{ target, param, value }]
  })

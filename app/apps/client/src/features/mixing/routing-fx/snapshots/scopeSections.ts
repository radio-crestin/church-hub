/** Which of a snapshot's recall-scope groups a section is in (X AIR Edit's Snapshots window). */
export type ScopeGroup = 'strips' | 'settings' | 'global'

export interface ScopeSection {
  group: ScopeGroup
  /** Its label key under `mixing:routingFx.snapshots.scope`, with `number` where there is one. */
  key: string
  number?: number
}

const run = (group: ScopeGroup, key: string, count: number): ScopeSection[] =>
  Array.from({ length: count }, (_, i) => ({ group, key, number: i + 1 }))

/**
 * A snapshot's recall scope, section by section in the order of its 59
 * `+`/`-` marks, as X AIR Edit sends `/-snap/NN/scope` (decoded by ticking
 * each box in turn): the strips, the DCAs and FX slots, then which
 * settings, then the global ones.
 */
export const SCOPE_SECTIONS: readonly ScopeSection[] = [
  ...run('strips', 'channel', 16),
  { group: 'strips', key: 'aux' },
  ...run('strips', 'fxReturn', 4),
  ...run('strips', 'bus', 6),
  ...run('strips', 'fxSend', 4),
  { group: 'strips', key: 'main' },
  ...run('global', 'dca', 4),
  ...run('global', 'fxSlot', 4),
  { group: 'settings', key: 'source' },
  { group: 'settings', key: 'input' },
  { group: 'settings', key: 'config' },
  { group: 'settings', key: 'eq' },
  { group: 'settings', key: 'dyn' },
  ...run('settings', 'sendBus', 6),
  ...run('settings', 'sendFx', 4),
  { group: 'settings', key: 'faderPan' },
  { group: 'settings', key: 'mute' },
  { group: 'global', key: 'inOut' },
  { group: 'global', key: 'globalConfig' },
]

export const SCOPE_GROUPS: readonly ScopeGroup[] = [
  'strips',
  'settings',
  'global',
]

/** A scope with every section recalled (an empty slot's, or when the console doesn't say). */
export const FULL_SCOPE = '+'.repeat(SCOPE_SECTIONS.length)

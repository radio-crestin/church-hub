import type { BroadcastTarget } from '../../types'
import type { BroadcastConfig, Bus, Strip } from '../types'

/** The strip or bus a target names in `config` (the object itself), or null when it is gone or names the mix. */
export function targetPart(
  config: BroadcastConfig,
  target: BroadcastTarget,
): Strip | Bus | null {
  const named = (list: (Strip | Bus)[]) =>
    list.find((item) => item.name === target.name) ?? null
  switch (target.node) {
    case 'mix':
      return null
    case 'master':
      return config.master
    case 'channel':
      return named(config.channels)
    case 'group':
      return named(config.groups)
    case 'fx':
      return named(config.fx)
  }
}

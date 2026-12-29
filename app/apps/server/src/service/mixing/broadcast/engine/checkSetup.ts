import { callBroadcast } from './callBroadcast'
import { checkedSetup } from './checkedSetup'
import { engineConfig } from '../cards/engineConfig'
import type { BroadcastConfig } from '../types'

/** Has the engine check a setup that doesn't play now, by its own rules; its sound cards may be unplugged. */
export async function checkSetup(config: BroadcastConfig): Promise<void> {
  const ids = [...new Set(config.channels.map(({ device }) => device?.id))]
  const numbered = engineConfig(config, {
    cardOf: (device) => ids.indexOf(device?.id),
  })
  await checkedSetup(() => callBroadcast('validate', { config: numbered }))
}

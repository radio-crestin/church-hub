import { inObsTurn } from './inObsTurn'
import { liveSounds } from './liveSounds'
import { setMuted } from './setMuted'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import type { ObsSoundSource } from './types'
import { readInventory } from '../inventory/readInventory'
import { obsRequester } from '../obsRequester'

/**
 * Mutes what else brings the room's sound into OBS, so only `source`'s is heard, and remembers which, to unmute
 * exactly those. `keep`: the input that plays it; `mixersOnly`: a microphone or a camera's own sound stays.
 */
export function muteOthers(
  source: ObsSoundSource,
  { keep, mixersOnly = false }: { keep?: string; mixersOnly?: boolean } = {},
): Promise<void> {
  return inObsTurn(async () => {
    const obs = obsRequester()
    const heard = await liveSounds(obs, await readInventory(obs))
    const others = heard.filter(
      ({ name, mixer }) => name !== keep && (mixer || !mixersOnly),
    )
    if (others.length === 0) return
    const names = others.map(({ name }) => name)
    const { muted } = readObsSound()
    // Remembered first: one muted and then forgotten would stay silent for good.
    upsertObsSound({
      muted: [
        ...muted.filter(({ name }) => !names.includes(name)),
        ...others.map(({ name, mixer }) => ({ name, mixer, for: source })),
      ],
    })
    await Promise.all(names.map((name) => setMuted(obs, name, true)))
  })
}

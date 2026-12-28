import { discoverConsoles } from '../../service/discoverConsoles'
import type { DiscoveredConsole, SavedConsole } from '../../types'

/** A mixer that answers now; `id` when Church Hub knows it already. */
export interface FoundMixer extends DiscoveredConsole {
  id?: string
  /** What people call it: the name saved for it, else its model and name. */
  title: string
}

const addressOf = ({ host, port }: { host: string; port: number }) =>
  `${host}:${port}`

/**
 * The mixers that answer now: whatever the network shows, and each saved one
 * asked at its own address (a router may drop the question asked to all).
 * Saved ones first. The practice mixer isn't one: it is chosen on purpose.
 */
export async function findMixers(saved: SavedConsole[]): Promise<FoundMixer[]> {
  const real = saved.filter((c) => c.kind !== 'practice')
  const answers = await Promise.all([
    discoverConsoles(),
    ...real.map(({ host, port }) => discoverConsoles({ host, port })),
  ])
  const byAddress = new Map(answers.flat().map((c) => [addressOf(c), c]))
  return [...byAddress.values()]
    .map((mixer) => {
      const known = real.find((c) => addressOf(c) === addressOf(mixer))
      return {
        ...mixer,
        id: known?.id,
        title:
          known?.name ??
          ([mixer.model, mixer.name].filter(Boolean).join(' · ') || mixer.host),
      }
    })
    .sort((a, b) => Number(!a.id) - Number(!b.id))
}

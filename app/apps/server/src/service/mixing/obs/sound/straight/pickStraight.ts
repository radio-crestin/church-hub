import { OBS_FEED, OBS_STRAIGHT } from '../../../broadcast/output/obsFeedNames'
import { useRank } from '../../inventory/useRank'
import type { ObsAudioInput, ObsInventory } from '../../types'
import type { ObsBefore } from '../types'

/** Every input that brings the mixer's sound into OBS without Church Hub's mix. */
export const straightInputs = ({ audioInputs }: ObsInventory) =>
  audioInputs.filter(
    (input) => input.looksLikeMixer && !input.video && input.name !== OBS_FEED,
  )

/**
 * The input that plays the sound straight from the mixer: of those in the scene on program, or that OBS played before
 * Church Hub set its sound (`before`), the one OBS plays now, else Church Hub's own, else the first. AI Mixing's
 * plug-in keeps muting its backup, so that one never is.
 */
export function pickStraight(
  inventory: ObsInventory,
  aiMixing: ReadonlySet<string>,
  before: ObsBefore | null,
): ObsAudioInput | null {
  const playedBefore = (name: string) =>
    before?.sounds.some((sound) => sound.name === name && !sound.muted)
  const usable = straightInputs(inventory).filter((input) => {
    if (aiMixing.has(input.name)) return false
    const rank = useRank(input)
    return (
      rank === 'program' || (rank === 'visible' && playedBefore(input.name))
    )
  })
  return (
    usable.find((input) => !input.muted) ??
    usable.find((input) => input.name === OBS_STRAIGHT) ??
    usable[0] ??
    null
  )
}

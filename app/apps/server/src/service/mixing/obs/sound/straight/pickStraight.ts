import { OBS_FEED, OBS_STRAIGHT } from '../../../broadcast/output/obsFeedNames'
import { useRank } from '../../inventory/useRank'
import type { ObsAudioInput, ObsInventory } from '../../types'
import type { ObsBefore } from '../types'

/** Every input that brings the mixer's sound into OBS without Church Hub's mix. */
export const straightInputs = ({ audioInputs }: ObsInventory) =>
  audioInputs.filter(
    (input) => input.looksLikeMixer && !input.video && input.name !== OBS_FEED,
  )

/** `one` alone is heard wherever `other` is; Church Hub's own is put in every scene. */
const covers = (one: ObsAudioInput, other: ObsAudioInput) =>
  one.name === OBS_STRAIGHT ||
  one.global ||
  (!other.global &&
    other.usedInScenes.every((scene) => one.usedInScenes.includes(scene)))

/**
 * The input that plays the sound straight from the mixer: of those in the scene on program, or that OBS played before
 * Church Hub set its sound (`before`), the one OBS plays now, else Church Hub's own, else the first. It is to be heard
 * alone, so not one that leaves a scene silent where another was heard. AI Mixing's plug-in keeps muting its backup,
 * so that one never is.
 */
export function pickStraight(
  inventory: ObsInventory,
  aiMixing: ReadonlySet<string>,
  before: ObsBefore | null,
): ObsAudioInput | null {
  const playedBefore = (name: string) =>
    before?.sounds.some((sound) => sound.name === name && !sound.muted)
  const inputs = straightInputs(inventory).filter(
    ({ name }) => !aiMixing.has(name),
  )
  const played = inputs.filter(
    ({ name, muted }) => !muted || playedBefore(name),
  )
  const usable = inputs.filter((input) => {
    if (!played.every((other) => covers(input, other))) return false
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

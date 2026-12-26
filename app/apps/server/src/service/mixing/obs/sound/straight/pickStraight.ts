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

/** OBS played it before Church Hub set its sound. */
const playedBefore = ({ name }: ObsAudioInput, before: ObsBefore | null) =>
  !!before?.sounds.some((sound) => sound.name === name && !sound.muted)

const played = (input: ObsAudioInput, before: ObsBefore | null) =>
  !input.muted || playedBefore(input, before)

/** The one Church Hub's own is made like: heard before one that isn't, on program before one in another scene. */
export function likeStraight(
  inventory: ObsInventory,
  before: ObsBefore | null,
): ObsAudioInput | undefined {
  const ranks = ['program', 'visible', 'hidden', 'unused']
  const place = (input: ObsAudioInput) =>
    ranks.indexOf(useRank(input)) + (played(input, before) ? 0 : ranks.length)
  return straightInputs(inventory).sort((a, b) => place(a) - place(b))[0]
}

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
  const inputs = straightInputs(inventory).filter(
    ({ name }) => !aiMixing.has(name),
  )
  const others = inputs.filter((input) => played(input, before))
  const usable = inputs.filter((input) => {
    if (!others.every((other) => covers(input, other))) return false
    const rank = useRank(input)
    return (
      rank === 'program' || (rank === 'visible' && playedBefore(input, before))
    )
  })
  return (
    usable.find((input) => !input.muted) ??
    usable.find((input) => input.name === OBS_STRAIGHT) ??
    usable[0] ??
    null
  )
}

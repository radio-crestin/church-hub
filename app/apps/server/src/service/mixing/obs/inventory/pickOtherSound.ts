import { USED_RANKS, useRank } from './useRank'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import type { ObsAudioInput, ObsInventory } from '../types'

/**
 * The mixer's sound by its other way into OBS: Church Hub's mix next to an input straight from the mixer, or the
 * input next to the mix, so one test lines up both. None when OBS has only one, or several could be meant.
 */
export function pickOtherSound(
  { audioInputs }: ObsInventory,
  audio: ObsAudioInput,
): ObsAudioInput | null {
  if (audio.name !== OBS_FEED) {
    return audioInputs.find((a) => a.name === OBS_FEED) ?? null
  }
  const straight = audioInputs.filter(
    (a) => a.looksLikeMixer && !a.video && a.name !== OBS_FEED,
  )
  const used = straight.filter((a) => USED_RANKS.includes(useRank(a)))
  const [only, ...more] = used.length ? used : straight
  return only && !more.length ? only : null
}

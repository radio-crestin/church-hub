import { describeAudio } from './describeAudio'
import { USED_RANKS, useRank } from './useRank'
import type { ObsAudioInput } from '../types'

/** The stream carries the mixer more than once: the test lines up only one. */
export function mixerWarnings(
  audioInputs: ObsAudioInput[],
  scenes: string[],
): string[] {
  const used = audioInputs.filter(
    (a) => a.looksLikeMixer && !a.muted && USED_RANKS.includes(useRank(a)),
  )
  if (used.length < 2) return []
  const list = used.map((a) => describeAudio(a, scenes)).join('; ')
  return [
    `The stream carries the mixer ${used.length} times, each with its own sync offset: ${list}. ` +
      'The test lines up only one: ask the user which one the stream should use, and hide or remove the others in OBS.',
  ]
}

import { USED_RANKS, useRank } from './useRank'
import type { ObsAudioInput } from '../types'

/**
 * The default mixer input is the only candidate on the top rank (on
 * program, else visible); a hidden or unused one never is.
 */
export function markMixerCandidates(audioInputs: ObsAudioInput[]): void {
  const candidates = audioInputs.filter((a) => a.looksLikeMixer)
  const top = USED_RANKS.find((rank) =>
    candidates.some((a) => useRank(a) === rank),
  )
  const onTop = candidates.filter((a) => useRank(a) === top)
  for (const a of candidates) {
    a.mixerCandidate = !USED_RANKS.includes(useRank(a))
      ? 'unused'
      : onTop.length === 1 && onTop[0] === a
        ? 'default'
        : 'ask'
  }
}

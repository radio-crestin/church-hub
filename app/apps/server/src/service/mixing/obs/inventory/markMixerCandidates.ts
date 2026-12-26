import { USED_RANKS, useRank } from './useRank'
import type { ObsAudioInput } from '../types'

/**
 * The default mixer input is the only candidate on the top rank (on
 * program, else visible), or the only one there that isn't muted; a hidden
 * or unused one never is.
 */
export function markMixerCandidates(audioInputs: ObsAudioInput[]): void {
  const candidates = audioInputs.filter((a) => a.looksLikeMixer)
  const top = USED_RANKS.find((rank) =>
    candidates.some((a) => useRank(a) === rank),
  )
  const ranked = candidates.filter((a) => useRank(a) === top)
  const heard = ranked.filter((a) => !a.muted)
  const onTop = heard.length ? heard : ranked
  for (const a of candidates) {
    a.mixerCandidate = !USED_RANKS.includes(useRank(a))
      ? 'unused'
      : onTop.length === 1 && onTop[0] === a
        ? 'default'
        : 'ask'
  }
}

import type { PerformerRole, VoiceProblem, VoiceProfile } from './types'
import type { CompStart } from './voiceStartTypes'

/** The compressor a voice starts with: by role, firmer for wide dynamics. */
export function voiceComp(
  role: PerformerRole,
  voice: VoiceProfile,
  problems: Set<VoiceProblem>,
): CompStart {
  if (role === 'speaker')
    return {
      ratio: 2.5,
      attackMs: 15,
      releaseMs: 200,
      reductionDb: [3, 6],
      why: 'speech: gentle and slow, for an even level without pumping',
    }
  if (role === 'rapper')
    return {
      ratio: 4,
      attackMs: 5,
      releaseMs: 80,
      reductionDb: [4, 8],
      why: 'rap: fast and firm, every word at the same level',
    }
  if (role === 'choir')
    return {
      ratio: 2,
      attackMs: 20,
      releaseMs: 200,
      reductionDb: [2, 4],
      why: 'choir mics: light, they pick up many voices',
    }
  if (problems.has('wide-dynamics') || voice.movesAround)
    return {
      ratio: 4,
      attackMs: 8,
      releaseMs: 120,
      reductionDb: [4, 8],
      why: 'wide dynamics: firmer ratio; on loud peaks also a limiter or ride the fader',
    }
  if (role === 'backing-vocal')
    return {
      ratio: 4,
      attackMs: 10,
      releaseMs: 100,
      reductionDb: [4, 6],
      why: 'backing: compressed harder so the blend stays steady under the lead',
    }
  return {
    ratio: 3,
    attackMs: 10,
    releaseMs: 120,
    reductionDb: [3, 6],
    why: 'lead: 3:1 for an even level that still breathes',
  }
}

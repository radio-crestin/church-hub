import { type PlanText, text } from '../../../planText/planText'
import type { BroadcastConfig, Profile } from '../../types'
import type { AiMixingBroadcast } from '../files/aiMixingSchema'

/** By effect, the parameter that sets its delay: only the setup changes it, never a profile (the engine's LATENCY_PARAMS). */
const DELAY_PARAM: Record<string, string> = {
  'ss-limiter': 'attackMs',
  'ss-dynamics': 'timing.lookaheadMs',
}

/**
 * AI Mixing's profiles, laid over the mix as it came (`config`): a setting for an effect that couldn't come goes with
 * it, and one that would change an effect's delay is left out and said.
 */
export function convertProfiles(
  profiles: AiMixingBroadcast['profiles'],
  config: Pick<BroadcastConfig, 'channels' | 'groups' | 'fx' | 'master'>,
): { profiles: Profile[]; left: PlanText[] } {
  const left: PlanText[] = []
  const parts = [
    ...config.channels,
    ...config.groups,
    ...config.fx,
    config.master,
  ]
  const converted = profiles.map((profile): Profile => {
    const inserts = profile.inserts.flatMap((setting) => {
      const { at, insert, params, bypass } = setting
      const part = parts.find((p) => p.name === at)
      const effect = part?.inserts.find((i) => i.id === insert)?.effect
      if (!effect) return []
      const delay = DELAY_PARAM[effect]
      const kept = Object.entries(params).filter(([id]) => id !== delay)
      if (kept.length < Object.keys(params).length) {
        left.push(
          text('aiMixing.left.profileDelay', { profile: profile.name, at }),
        )
      }
      return [
        {
          at,
          insert,
          params: Object.fromEntries(kept),
          ...(bypass !== null && { bypass }),
        },
      ]
    })
    const channels = profile.channels.filter(({ name }) =>
      config.channels.some((c) => c.name === name),
    )
    return { name: profile.name, channels, inserts }
  })
  return { profiles: converted, left }
}

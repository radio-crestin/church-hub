import type { Profile, Rules } from '../../types'
import type { AiMixingBroadcast } from '../files/aiMixingSchema'

const MODES = ['speech', 'song', 'prayer'] as const

/** AI Mixing's rules whose profile came (or `auto`): what OBS shows and what it hears → the profile. */
export function convertRules(
  { scenes, modes }: AiMixingBroadcast['rules'],
  profiles: Profile[],
): Rules {
  const there = (name: string | undefined): name is string =>
    name === 'auto' || profiles.some((p) => p.name === name)
  return {
    scenes: Object.fromEntries(
      Object.entries(scenes).filter(([, profile]) => there(profile)),
    ),
    modes: Object.fromEntries(
      MODES.filter((mode) => there(modes[mode])).map((mode) => [
        mode,
        modes[mode],
      ]),
    ),
  }
}

import type { BroadcastConfig } from '../types'

/** The parts of a setup that name its channels, without channel `name`: its strip, its place in detection and in the profiles. */
export function withoutChannel(
  config: BroadcastConfig,
  name: string,
): BroadcastConfig {
  const others = (list: string[]) => list.filter((item) => item !== name)
  const { detect, profiles } = config
  return {
    ...config,
    channels: config.channels.filter((channel) => channel.name !== name),
    detect: {
      ...detect,
      speech: others(detect.speech),
      team: others(detect.team),
      room: others(detect.room),
    },
    profiles: profiles.map((profile) => ({
      ...profile,
      channels: profile.channels.filter((channel) => channel.name !== name),
      inserts: profile.inserts.filter((insert) => insert.at !== name),
    })),
  }
}

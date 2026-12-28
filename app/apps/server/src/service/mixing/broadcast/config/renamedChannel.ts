import type { BroadcastConfig } from '../types'

/** The parts of a setup that name its channels, with channel `from` called `to` in each: its strip, detection and the profiles. */
export function renamedChannel(
  config: BroadcastConfig,
  from: string,
  to: string,
): BroadcastConfig {
  const renamed = (name: string) => (name === from ? to : name)
  const { detect, profiles } = config
  return {
    ...config,
    channels: config.channels.map((channel) => ({
      ...channel,
      name: renamed(channel.name),
    })),
    detect: {
      ...detect,
      speech: detect.speech.map(renamed),
      team: detect.team.map(renamed),
      room: detect.room.map(renamed),
    },
    profiles: profiles.map((profile) => ({
      ...profile,
      channels: profile.channels.map((channel) => ({
        ...channel,
        name: renamed(channel.name),
      })),
      inserts: profile.inserts.map((insert) => ({
        ...insert,
        at: renamed(insert.at),
      })),
    })),
  }
}

import type { Stage } from '../../stage'
import type { ChannelLink } from '../types'

/** The channels the stage's mics and DI'd sources are on. */
export function stageChannelLinks(stage: Stage): ChannelLink[] {
  return [
    ...stage.mics.flatMap((m) =>
      m.input
        ? [{ channel: m.input.channel, why: `the stage mic "${m.name}"` }]
        : [],
    ),
    ...stage.sources.flatMap((s) =>
      (s.inputs ?? []).map((ref) => ({
        channel: ref.channel,
        why: `the stage source "${s.name}"`,
      })),
    ),
  ]
}

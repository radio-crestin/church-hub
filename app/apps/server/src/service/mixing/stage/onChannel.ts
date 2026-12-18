import type { Stage, StageMic, StageSource } from './types'

/** What is plugged into a channel: mics wired to it and sources DI'd straight in. */
export function onChannel(
  stage: Stage,
  channel: number,
): { mics: StageMic[]; sources: StageSource[] } {
  return {
    mics: stage.mics.filter((m) => m.input?.channel === channel),
    sources: stage.sources.filter((s) =>
      s.inputs?.some((i) => i.channel === channel),
    ),
  }
}

import { onChannel } from './onChannel'
import type { Stage } from './types'

/** 'mic "Kick in" (Beta 91A) on Kick', 'Keys (DI)': what a channel row of the input list shows. */
export function channelUsers(stage: Stage, channel: number): string[] {
  const linked = onChannel(stage, channel)
  const sourceName = (id?: string) =>
    stage.sources.find((s) => s.id === id)?.name
  return [
    ...linked.mics.map(
      (m) =>
        `mic "${m.name}"${m.model ? ` (${m.model})` : ''}${m.sourceId ? ` on ${sourceName(m.sourceId)}` : ''}`,
    ),
    ...linked.sources.map((s) => `${s.name} (DI)`),
  ]
}

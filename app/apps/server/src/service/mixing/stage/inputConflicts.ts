import type { Stage } from './types'

/** Two things wired to the same channel: usually a typo in the channel number. */
export function inputConflicts(stage: Stage): string[] {
  const users = [
    ...stage.mics.flatMap((m) =>
      m.input ? [{ label: `mic "${m.name}"`, channel: m.input.channel }] : [],
    ),
    ...stage.sources.flatMap((s) =>
      (s.inputs ?? []).map((i) => ({
        label: `source "${s.name}" (DI)`,
        channel: i.channel,
      })),
    ),
  ]
  return users.flatMap((a, i) =>
    users
      .slice(i + 1)
      .filter((b) => b.channel === a.channel)
      .map((b) => `${a.label} and ${b.label} are both on Ch ${a.channel}`),
  )
}

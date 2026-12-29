import type { InputSelection } from '../types'

interface TakesInput {
  source: number
  device?: { id: string }
}

/** The inputs a mixer's channels take already, by sound input. */
export function takenInputs(channels: TakesInput[]): InputSelection {
  const taken: InputSelection = {}
  for (const { source, device } of channels) {
    const key = device?.id ?? 'console'
    taken[key] = [...(taken[key] ?? []), source]
  }
  return taken
}

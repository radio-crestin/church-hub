import { monitorStreams } from './monitorStreams'

/** The mixes streaming now and how many listen to each. */
export function monitorStreamsStatus(): {
  mixKey: string
  listeners: number
}[] {
  return [...monitorStreams.values()].map((s) => ({
    mixKey: s.mixKey,
    listeners: s.listeners.size,
  }))
}

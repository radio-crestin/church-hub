import type { MidiTask, MidiTaskResults } from './types'
import { runHeavyJob } from '../heavy-work/runHeavyJob'

/**
 * How long the helper waits for another file before it ends: it holds the
 * SoundFont in memory, and reading that again takes a second.
 */
const IDLE_MS = 60_000

let last: Promise<unknown> = Promise.resolve()

/** Runs a MIDI task in its helper, after the ones already waiting. */
export function runMidiTask<T extends MidiTask>(
  task: T,
): Promise<MidiTaskResults[T['type']]> {
  const done = last.then(() =>
    runHeavyJob<MidiTaskResults[T['type']]>('midi', task, { keepMs: IDLE_MS }),
  )
  last = done.catch(() => {})
  return done
}

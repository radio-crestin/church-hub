import { renderMidiFile } from './renderMidiFile'
import type { MidiTask, MidiTaskResults } from './types'
import type { HeavyJob } from '../heavy-work/types'
import { findVerseTimes, readMidiMusic } from '../verse-timing'

/** The longest file takes a slow computer a minute or two. */
const LONGEST_MS = 5 * 60_000

/** Renders a MIDI file to audio, or finds its verses' times: seconds of CPU. */
export const midiJob: HeavyJob<
  MidiTask,
  MidiTaskResults[MidiTask['type']]
> = async (task, work) => {
  work.expect(LONGEST_MS)
  if (task.type === 'render') {
    await renderMidiFile(task)
    return null
  }
  return findVerseTimes(readMidiMusic(task.midiPath), task.slides, task.repeats)
}

/**
 * Renders MIDI files to audio and finds their verses' times off the server's
 * main thread: a song takes seconds of CPU. A separate entrypoint of the
 * compiled sidecar (scripts/workerEntrypoints.ts).
 */
import { renderMidiFile } from './renderMidiFile'
import type {
  MidiJob,
  MidiJobResults,
  MidiWorkerAnswer,
  MidiWorkerRequest,
} from './types'
import { findVerseTimes, readMidiMusic } from '../verse-timing'

declare const self: Worker

async function run(job: MidiJob): Promise<MidiJobResults[MidiJob['type']]> {
  if (job.type === 'render') {
    await renderMidiFile(job)
    return null
  }
  return findVerseTimes(readMidiMusic(job.midiPath), job.slides, job.repeats)
}

self.onmessage = async (event: MessageEvent<MidiWorkerRequest>) => {
  const { id, job } = event.data
  let answer: MidiWorkerAnswer
  try {
    answer = { id, result: await run(job) }
  } catch (error) {
    answer = { id, error: String(error) }
  }
  self.postMessage(answer)
}

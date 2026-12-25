import {
  type BasicMIDI,
  type BasicSoundBank,
  SpessaSynthProcessor,
  SpessaSynthSequencer,
} from 'spessasynth_core'

import { SAMPLE_RATE, TAIL_SECONDS } from './joinParts'

/** Between modulator and LFO updates: spessasynth recommends a small one. */
const BLOCK_SIZE = 128
const CHANNELS = 16
const DRUM_CHANNEL = 9
const NOTE_ON = 0x90
const SUSTAIN_PEDAL = 64
/** A chord's notes rarely start at the very same time. */
const CHORD_SECONDS = 0.04

/** When the last notes before a second of the file start. */
function lastChordStart(midi: BasicMIDI, second: number): number {
  let last = 0
  for (const { events } of midi.tracks) {
    for (const { statusByte, data, ticks } of events) {
      if ((statusByte & 0xf0) !== NOTE_ON || !data[1]) continue
      const start = midi.midiTicksToSeconds(ticks)
      if (start < second - CHORD_SECONDS && start > last) last = start
    }
  }
  return last
}

/**
 * The file played from its beginning to a second of it, where its last chord
 * is held and rings on: left and right.
 */
export async function renderUntil(
  midi: BasicMIDI,
  bank: BasicSoundBank,
  second: number,
): Promise<Float32Array[]> {
  const synth = new SpessaSynthProcessor(SAMPLE_RATE, { eventsEnabled: false })
  synth.soundBankManager.addSoundBank(bank, 'main')
  await synth.ready
  synth.setSystemParameter('autoAllocateVoices', true)

  const sequencer = new SpessaSynthSequencer(synth)
  sequencer.loadNewSongList([midi])
  sequencer.play()

  const samples = Math.ceil(SAMPLE_RATE * (second + TAIL_SECONDS))
  const end = Math.floor(SAMPLE_RATE * second)
  const held = SAMPLE_RATE * (lastChordStart(midi, second) + CHORD_SECONDS)
  const left = new Float32Array(samples)
  const right = new Float32Array(samples)
  for (let filled = 0; filled < samples; filled += BLOCK_SIZE) {
    if (filled < end) sequencer.processTick()
    if (filled >= held && filled < end) {
      // Each time: the file may lift the pedal itself.
      for (let channel = 0; channel < CHANNELS; channel++) {
        if (channel !== DRUM_CHANNEL) {
          synth.controllerChange(channel, SUSTAIN_PEDAL, 127)
        }
      }
    }
    synth.process(left, right, filled, Math.min(BLOCK_SIZE, samples - filled))
  }
  return [left, right]
}

import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import {
  audioToWav,
  BasicMIDI,
  type BasicSoundBank,
  SoundBankLoader,
  SpessaSynthProcessor,
  SpessaSynthSequencer,
} from 'spessasynth_core'

import type { MidiJob } from './types'

const SAMPLE_RATE = 44_100
/** Between modulator and LFO updates: spessasynth recommends a small one. */
const BLOCK_SIZE = 128
/** Lets the last notes ring out. */
const TAIL_SECONDS = 2

function toArrayBuffer(bytes: Buffer): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer
}

/** Read once: it stays with the worker for its next files. */
let loaded: { path: string; bank: BasicSoundBank } | null = null

function soundBank(path: string): BasicSoundBank {
  if (loaded?.path !== path) {
    const bank = SoundBankLoader.fromArrayBuffer(
      toArrayBuffer(readFileSync(path)),
    )
    loaded = { path, bank }
  }
  return loaded.bank
}

/** The file played once, its last notes ringing out: left and right. */
async function renderOnce(
  midi: BasicMIDI,
  bank: BasicSoundBank,
): Promise<Float32Array[]> {
  const synth = new SpessaSynthProcessor(SAMPLE_RATE, { eventsEnabled: false })
  synth.soundBankManager.addSoundBank(bank, 'main')
  await synth.ready
  synth.setSystemParameter('autoAllocateVoices', true)

  const sequencer = new SpessaSynthSequencer(synth)
  sequencer.loadNewSongList([midi])
  sequencer.play()

  const samples = Math.ceil(SAMPLE_RATE * (midi.duration + TAIL_SECONDS))
  const left = new Float32Array(samples)
  const right = new Float32Array(samples)
  for (let filled = 0; filled < samples; filled += BLOCK_SIZE) {
    sequencer.processTick()
    synth.process(left, right, filled, Math.min(BLOCK_SIZE, samples - filled))
  }
  return [left, right]
}

/**
 * One channel played again and again: each repeat starts exactly when the tune
 * ends, over the ringing of the one before. One that stops early fades out.
 */
function repeatChannel(
  once: Float32Array,
  fileSeconds: number,
  repeats: number,
  seconds: number,
): Float32Array {
  const end = Math.round(seconds * SAMPLE_RATE)
  const tail = TAIL_SECONDS * SAMPLE_RATE
  const audio = new Float32Array(end + tail)
  for (let repeat = 0; repeat < repeats; repeat++) {
    const from = Math.round(repeat * fileSeconds * SAMPLE_RATE)
    const count = Math.min(once.length, audio.length - from)
    for (let i = 0; i < count; i++) {
      audio[from + i] = (audio[from + i] as number) + (once[i] as number)
    }
  }
  if (seconds < repeats * fileSeconds) {
    for (let i = 0; i < tail; i++) {
      audio[end + i] = (audio[end + i] as number) * (1 - i / tail)
    }
  }
  return audio
}

/**
 * Renders a MIDI file to a stereo WAV with the SoundFont, its tune `repeats`
 * times. Written to a temporary file first, so a cached WAV is always
 * complete.
 */
export async function renderMidiFile({
  midiPath,
  soundFontPath,
  outPath,
  repeats,
  seconds,
}: Omit<Extract<MidiJob, { type: 'render' }>, 'type'>): Promise<void> {
  const midi = BasicMIDI.fromArrayBuffer(toArrayBuffer(readFileSync(midiPath)))
  const once = await renderOnce(midi, soundBank(soundFontPath))
  const channels = once.map((channel) =>
    repeatChannel(channel, midi.duration, repeats, seconds),
  )
  const partial = `${outPath}.partial`
  writeFileSync(partial, new Uint8Array(audioToWav(channels, SAMPLE_RATE)))
  renameSync(partial, outPath)
}

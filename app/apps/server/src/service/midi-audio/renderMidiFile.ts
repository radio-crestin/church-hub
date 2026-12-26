import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import {
  audioToWav,
  BasicMIDI,
  type BasicSoundBank,
  SoundBankLoader,
} from 'spessasynth_core'

import { joinParts, SAMPLE_RATE } from './joinParts'
import { renderUntil } from './renderUntil'
import type { MidiTask } from './types'

function toArrayBuffer(bytes: Buffer): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer
}

/** Read once: it stays with the helper for its next files. */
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

/**
 * Renders the parts of a MIDI file that play to a stereo WAV with the
 * SoundFont. Written to a temporary file first, so a cached WAV is always
 * complete.
 */
export async function renderMidiFile({
  midiPath,
  soundFontPath,
  outPath,
  parts,
}: Omit<Extract<MidiTask, { type: 'render' }>, 'type'>): Promise<void> {
  const midi = BasicMIDI.fromArrayBuffer(toArrayBuffer(readFileSync(midiPath)))
  const left = new Map<number, Float32Array>()
  const right = new Map<number, Float32Array>()
  for (const { to } of parts) {
    if (left.has(to)) continue
    const [l, r] = await renderUntil(midi, soundBank(soundFontPath), to)
    left.set(to, l as Float32Array)
    right.set(to, r as Float32Array)
  }
  const channels = [joinParts(parts, left), joinParts(parts, right)]
  const partial = `${outPath}.partial`
  writeFileSync(partial, new Uint8Array(audioToWav(channels, SAMPLE_RATE)))
  renameSync(partial, outPath)
}

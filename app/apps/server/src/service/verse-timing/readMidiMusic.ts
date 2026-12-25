import { readFileSync } from 'node:fs'
import { BasicMIDI } from 'spessasynth_core'

import type {
  MidiLyric,
  MidiMusic,
  MidiNote,
  MidiTempo,
  MidiVoice,
} from './types'

const NOTE_ON = 0x90
const NOTE_OFF = 0x80
const DRUM_CHANNEL = 9

/** The words of a karaoke file: "@" lines are its credits, not sung. */
function readLyrics(midi: BasicMIDI): MidiLyric[] {
  const decoder = new TextDecoder('windows-1250')
  return midi.lyrics
    .map((event) => ({
      start: midi.midiTicksToSeconds(event.ticks),
      text: decoder.decode(event.data),
    }))
    .filter((lyric) => !lyric.text.startsWith('@'))
}

function readVoices(midi: BasicMIDI): MidiVoice[] {
  return midi.tracks.flatMap((track) => {
    const byChannel = new Map<number, MidiNote[]>()
    const sounding = new Map<string, MidiNote>()
    for (const event of track.events) {
      const kind = event.statusByte & 0xf0
      const channel = event.statusByte & 0x0f
      if (kind !== NOTE_ON && kind !== NOTE_OFF) continue
      if (channel === DRUM_CHANNEL) continue
      const pitch = event.data[0] as number
      const time = midi.midiTicksToSeconds(event.ticks)
      const key = `${channel}:${pitch}`
      const open = sounding.get(key)
      if (open) {
        open.end = time
        sounding.delete(key)
      }
      if (kind === NOTE_ON && (event.data[1] as number) > 0) {
        const note = { start: time, end: time, pitch }
        sounding.set(key, note)
        byChannel.set(channel, [...(byChannel.get(channel) ?? []), note])
      }
    }
    return [...byChannel.values()].map((notes) => ({ name: track.name, notes }))
  })
}

function readTempos(midi: BasicMIDI): MidiTempo[] {
  return midi.tempoChanges
    .map(({ ticks, tempo }) => ({
      start: midi.midiTicksToSeconds(ticks),
      beatSeconds: 60 / tempo,
    }))
    .reverse()
}

/** What a MIDI file plays: each voice's notes, its words, tempo and length. */
export function readMidiMusic(path: string): MidiMusic {
  const bytes = readFileSync(path)
  const midi = BasicMIDI.fromArrayBuffer(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  )
  return {
    duration: midi.duration,
    tempos: readTempos(midi),
    voices: readVoices(midi),
    lyrics: readLyrics(midi),
  }
}

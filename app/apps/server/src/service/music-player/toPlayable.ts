import { createLogger } from '../../utils/logger'
import { renderMidiAudio } from '../midi-audio/renderMidiAudio'
import type { AudioFormat } from '../music/types'
import { libraryMidiAudio } from '../song-music/timing/libraryMidiAudio'
import type { PlayedPart } from '../verse-timing'

const logger = createLogger('music-player')

interface PlayableFile {
  path: string
  format: AudioFormat
}

/** What the audio server plays for a file of the library. */
export interface Playable {
  path: string
  /** What plays of a MIDI file; none for other music. */
  parts: PlayedPart[]
}

export async function toPlayable(file: PlayableFile): Promise<Playable> {
  if (file.format !== 'midi') return { path: file.path, parts: [] }
  const audio = await libraryMidiAudio(file.path)
  return { path: await renderMidiAudio(audio), parts: audio.parts }
}

/** Makes the next track's audio while this one plays, so it starts at once. */
export function prepareNext(next: { file: PlayableFile } | null): void {
  if (next?.file.format !== 'midi') return
  toPlayable(next.file).catch((error) => {
    logger.warning(`Could not prepare ${next.file.path}: ${error}`)
  })
}

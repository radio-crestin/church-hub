import { createLogger } from '../../utils/logger'
import { renderMidiAudio } from '../midi-audio/renderMidiAudio'
import type { AudioFormat } from '../music/types'
import { libraryMidiAudio } from '../song-music/timing/libraryMidiAudio'

const logger = createLogger('music-player')

interface PlayableFile {
  path: string
  format: AudioFormat
}

/** The file the audio server plays for one of the library's. */
export async function playablePath(file: PlayableFile): Promise<string> {
  if (file.format !== 'midi') return file.path
  return renderMidiAudio(await libraryMidiAudio(file.path))
}

/** Makes the next track's audio while this one plays, so it starts at once. */
export function prepareNext(next: { file: PlayableFile } | null): void {
  if (next?.file.format !== 'midi') return
  playablePath(next.file).catch((error) => {
    logger.warning(`Could not prepare ${next.file.path}: ${error}`)
  })
}

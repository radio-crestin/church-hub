import { getMusicTiming } from './getMusicTiming'
import { libraryMidiAudio } from './libraryMidiAudio'
import { midiAudioPath } from '../../midi-audio/midiStore'
import { renderMidiAudio } from '../../midi-audio/renderMidiAudio'
import type { MidiAudio } from '../../midi-audio/types'
import type { MusicFile } from '../../music'
import {
  executeCommand,
  getCurrentTrack,
  playAudioFile,
} from '../../music-player'

/** The file's audio with its tune played `repeats` times. */
async function repeatedAudio(
  file: MusicFile,
  repeats: number,
): Promise<MidiAudio> {
  const audio = await libraryMidiAudio(file.path)
  const timing = await getMusicTiming(file, repeats)
  return { ...audio, repeats, seconds: timing?.seconds ?? audio.seconds }
}

/** What the player plays now, when it is a preview of a song's music. */
let playing: { fileId: number; path: string } | null = null

/**
 * Plays a file from a second on, to hear where its verses start. It plays in
 * place of the queue's track, with its tune repeated as the dialog says.
 * False when there is no audio server.
 */
export async function playMusicPreview(
  file: MusicFile,
  repeats: number,
  fromSeconds: number,
): Promise<boolean> {
  const audio =
    file.format === 'midi' ? await repeatedAudio(file, repeats) : null
  const path = audio ? midiAudioPath(audio) : file.path
  if (audio) await renderMidiAudio(audio)
  const audible = await playAudioFile(
    path,
    file.song?.title ?? file.title ?? file.filename,
  )
  playing = { fileId: file.id, path }
  if (audible && fromSeconds > 0) {
    await executeCommand({ type: 'seek', time: fromSeconds })
  }
  return audible
}

/** Stops the preview, if it is still what the player plays. */
export async function stopMusicPreview(fileId: number): Promise<void> {
  const isPlaying =
    playing?.fileId === fileId && getCurrentTrack()?.path === playing.path
  playing = null
  if (isPlaying) await executeCommand({ type: 'stop' })
}

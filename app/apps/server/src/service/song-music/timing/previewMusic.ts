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
  if (!timing) return audio
  return { hash: audio.hash, parts: timing.parts, seconds: timing.seconds }
}

/** The preview asked for last, playing or still being rendered. */
let preview: { fileId: number; path: string } | null = null

/** `stopped`: before its audio was ready; `silent`: there is no audio server. */
export type PreviewResult = 'audible' | 'silent' | 'stopped'

/**
 * Plays a file from a second on, to hear where its verses start. It plays in
 * place of the queue's track, with its tune repeated as the dialog says.
 */
export async function playMusicPreview(
  file: MusicFile,
  repeats: number,
  fromSeconds: number,
): Promise<PreviewResult> {
  const asked = { fileId: file.id, path: file.path }
  preview = asked
  if (file.format === 'midi') {
    const audio = await repeatedAudio(file, repeats)
    asked.path = midiAudioPath(audio)
    await renderMidiAudio(audio)
    if (preview !== asked) return 'stopped'
  }
  const audible = await playAudioFile(
    asked.path,
    file.song?.title ?? file.title ?? file.filename,
  )
  if (!audible) return 'silent'
  if (fromSeconds > 0) {
    await executeCommand({ type: 'seek', time: fromSeconds })
  }
  return 'audible'
}

/** Stops the preview: one not ready yet never starts. */
export async function stopMusicPreview(fileId: number): Promise<void> {
  if (preview?.fileId !== fileId) return
  const isPlaying = getCurrentTrack()?.path === preview.path
  preview = null
  if (isPlaying) await executeCommand({ type: 'stop', atOnce: true })
}

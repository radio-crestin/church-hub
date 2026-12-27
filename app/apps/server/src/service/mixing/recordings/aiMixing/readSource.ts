import { readdirSync } from 'node:fs'
import { basename, isAbsolute, join } from 'node:path'

import type { AiMixingManifest } from './manifestSchema'
import { readManifest } from './readManifest'
import { readNotes } from './readNotes'
import { readTrackWav } from './readTrackWav'
import type { SourceRecording, SourceTrack } from './types'
import { mixingLogger } from '../../logger'
import { type PlanText, text } from '../../planText/planText'
import type { WavInfo } from '../analysis/types'

const SAFE_ID = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/

/** AI Mixing's id for it, else its folder's name (the same, as AI Mixing leaves it), fit to be a folder here. */
export function sourceId(dir: string, manifest: AiMixingManifest): string {
  const known = [manifest.id, basename(dir)].find((id) => SAFE_ID.test(id))
  return known ?? `ai-mixing_${basename(dir).replace(/[^A-Za-z0-9_-]/g, '_')}`
}

/** A track's samples; null, as when its file is gone, when the system refuses to read it. */
function readOrLose(path: string, finished: boolean): WavInfo | null {
  try {
    return readTrackWav(path, finished)
  } catch (error) {
    mixingLogger.warn("A track of AI Mixing's can't be read", {
      path,
      error: String(error),
    })
    return null
  }
}

/**
 * Reads one of AI Mixing's recordings from its folder: its details, notes, and which tracks' sound is there. Throws
 * when the folder can't be opened.
 */
export function readSource(dir: string): SourceRecording {
  readdirSync(dir)
  const { manifest, guessed } = readManifest(dir)
  const { notes, damaged } = readNotes(dir)
  const finished = manifest.status !== 'recording'
  const tracks: SourceTrack[] = []
  const lost: string[] = []
  for (const track of manifest.tracks) {
    const path = isAbsolute(track.file) ? track.file : join(dir, track.file)
    const wav = readOrLose(path, finished)
    if (wav) tracks.push({ ...track, path, wav })
    else lost.push(track.name || track.input || String(track.index))
  }
  const missing: PlanText[] = [
    ...(guessed ? [text('aiMixingRecordings.missing.details')] : []),
    ...(lost.length
      ? [text('aiMixingRecordings.missing.sound', { tracks: lost.join(', ') })]
      : []),
    ...(damaged ? [text('aiMixingRecordings.missing.notes')] : []),
  ]
  return {
    id: sourceId(dir, manifest),
    dir,
    manifest,
    tracks,
    notes,
    durationMs: Math.max(0, ...tracks.map((track) => track.wav.durationMs)),
    bytes: tracks.reduce((sum, track) => sum + track.wav.dataBytes, 0),
    missing,
    noSound: tracks.length ? null : text('aiMixingRecordings.noSound.files'),
  }
}

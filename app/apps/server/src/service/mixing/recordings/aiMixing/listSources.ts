import { basename, resolve } from 'node:path'

import { hasSound } from './hasSound'
import { FOLDER_NAME } from './isRecordingFolder'
import { manifestSchema } from './manifestSchema'
import { ownRecordingFolders } from './ownRecordingFolders'
import { readSource, sourceId } from './readSource'
import { recordingFoldersIn } from './recordingFoldersIn'
import { sourceKey } from './sourceKey'
import type { HeardBefore, SourceRecording } from './types'
import { mixingLogger } from '../../logger'
import { text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'

/** A recording whose folder can't be read at all: listed all the same, saying so, by its folder's name and date. */
function unreadable(dir: string, error: Error): SourceRecording {
  const name = basename(dir)
  const at = FOLDER_NAME.exec(name)
  const manifest = {
    ...manifestSchema.parse({
      name,
      createdAt: at ? `${at[1]}T${at[2]}:${at[3]}:${at[4]}.000Z` : undefined,
    }),
    tracks: [],
  }
  return {
    id: sourceId(dir, manifest),
    dir,
    manifest,
    tracks: [],
    notes: [],
    durationMs: 0,
    bytes: 0,
    missing: [],
    noSound: text('aiMixingRecordings.noSound.unreadable', {
      why: rawText(error.message),
    }),
  }
}

/** A recording with the reason there is nothing to hear in it, when there isn't: every track is silent. */
function listened(
  source: SourceRecording,
  heard: HeardBefore,
  beforeTrack: () => void,
): SourceRecording {
  if (source.noSound) return source
  const isHeard =
    heard[sourceKey(source)] ??
    source.tracks.some(({ path, wav }) => {
      beforeTrack()
      return hasSound(path, wav)
    })
  return isHeard
    ? source
    : { ...source, noSound: text('aiMixingRecordings.noSound.silent') }
}

/**
 * AI Mixing's recordings, newest first: this computer's, or those in a folder copied from another one, each listened
 * to for any sound (`heard`: what was found before). Only read. Runs in a helper (readSources): a church has hundreds
 * of files.
 */
export function listSources(
  folder: string | undefined,
  heard: HeardBefore,
  beforeTrack: () => void,
): SourceRecording[] {
  const dirs = folder
    ? recordingFoldersIn(resolve(folder))
    : ownRecordingFolders()
  const sources = dirs.map((dir) => {
    beforeTrack()
    try {
      return listened(readSource(dir), heard, beforeTrack)
    } catch (error) {
      mixingLogger.error("An AI Mixing recording can't be read", {
        dir,
        error: String(error),
      })
      return unreadable(dir, error as Error)
    }
  })
  // One kept in two places comes once: the copy with sound.
  const byId = new Map(
    [
      ...sources.filter((source) => source.noSound),
      ...sources.filter((source) => !source.noSound),
    ].map((source) => [source.id, source] as const),
  )
  return [...byId.values()].sort((a, b) =>
    (b.manifest.createdAt ?? '').localeCompare(a.manifest.createdAt ?? ''),
  )
}

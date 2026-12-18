import { readdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

import { groupTakes } from './groupTakes'
import { locateMedia } from './locateMedia'
import { parseAbleton } from './parseAbleton'
import { parseReaper } from './parseReaper'
import { parseStems } from './parseStems'
import { parseWaveform } from './parseWaveform'
import { sessionFormatOf } from './sessionFormatOf'
import { takesNotInEdit } from './takesNotInEdit'
import type { ParsedSession } from './types'
import { unsupportedReason } from './unsupportedReason'
import { MixingInputError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'

function listDir(dir: string): string[] {
  try {
    return readdirSync(dir).map((n) => join(dir, n))
  } catch {
    return []
  }
}

async function parse(
  target: string,
  isFolder: boolean,
  mediaFolders: string[],
): Promise<ParsedSession> {
  const format = isFolder ? 'stems' : sessionFormatOf(target)
  const options = { mediaFolders }
  switch (format) {
    case 'waveform':
      return parseWaveform(target, options)
    case 'reaper':
      return parseReaper(target, options)
    case 'ableton':
      return parseAbleton(target, options)
    case 'stems':
      return parseStems(target)
    default:
      throw new MixingInputError(
        'Choose a Waveform (.tracktionedit), Reaper (.rpp) or Ableton (.als) session, a folder of stems or a WAV/AIFF/FLAC file.',
      )
  }
}

/** A session file, stems folder or audio file read, its takes grouped and its audio files found. */
export async function readSession(
  target: string,
  mediaFolders: string[],
): Promise<ParsedSession> {
  const resolved = resolve(target)
  const stat = statSync(resolved, { throwIfNoEntry: false })
  if (!stat) throw new MixingInputError(`Not found: ${resolved}`)
  const reason = unsupportedReason(resolved)
  if (reason) throw new MixingInputError(reason.message)
  let session: ParsedSession
  try {
    session = await parse(resolved, stat.isDirectory(), mediaFolders)
  } catch (error) {
    if (error instanceof MixingInputError) throw error
    // A file that isn't what its name says, or a damaged one: the user's to fix.
    mixingLogger.warn('Import: a session not read', {
      target: resolved,
      error: String(error),
    })
    throw new MixingInputError(
      `${basename(resolved)} can't be read: ${(error as Error).message}`,
    )
  }
  if (session.format === 'waveform' || session.format === 'reaper')
    groupTakes(session)
  locateMedia(session, mediaFolders)
  if (session.takes) session.takes.push(...takesNotInEdit(session, listDir))
  return session
}

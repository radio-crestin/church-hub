import { readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import { browsePlaces } from './browsePlaces'
import { isAudioFile } from './isAudioFile'
import { naturalOrder } from './naturalOrder'
import { sessionFormatOf } from './sessionFormatOf'
import type { BrowseEntry, BrowseResult } from './types'
import { unsupportedReason } from './unsupportedReason'
import { MixingInputError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'
import { recordingFoldersIn } from '../aiMixing/recordingFoldersIn'

const KIND_ORDER: Record<BrowseEntry['kind'], number> = {
  session: 0,
  unsupported: 1,
  folder: 2,
  audio: 3,
}

/**
 * A folder on the computer running Church Hub, for picking a session to import without typing a path: its
 * sub-folders, sessions, audio files, and formats that need exporting first. Home by default; "~" works; a file
 * lists its folder. Hidden entries and symlinks are left out.
 */
export function browseFolder(dir?: string): BrowseResult {
  const folder = resolve(dir?.replace(/^~(?=$|[\\/])/, homedir()) || homedir())
  const stat = statSync(folder, { throwIfNoEntry: false })
  if (!stat) throw new MixingInputError(`Not found: ${folder}`)
  if (!stat.isDirectory()) return browseFolder(dirname(folder))
  const entries: BrowseEntry[] = []
  for (const e of readdirSync(folder, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue
    const full = join(folder, e.name)
    const unsupported = unsupportedReason(full)
    if (unsupported) {
      entries.push({
        name: e.name,
        path: full,
        kind: 'unsupported',
        detail: unsupported.text,
      })
    } else if (e.isDirectory()) {
      entries.push({ name: e.name, path: full, kind: 'folder' })
    } else if (e.isFile()) {
      const format = sessionFormatOf(full)
      if (!format) continue
      const size = statSync(full, { throwIfNoEntry: false })?.size
      entries.push(
        isAudioFile(full)
          ? { name: e.name, path: full, kind: 'audio', size }
          : {
              name: e.name,
              path: full,
              kind: 'session',
              detail: text(`format.${format}`),
              size,
            },
      )
    }
  }
  entries.sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || naturalOrder(a.name, b.name),
  )
  const parent = dirname(folder)
  return {
    path: folder,
    parent: parent === folder ? null : parent,
    entries,
    aiMixingRecordings: recordingFoldersIn(folder).length,
    audioFiles: entries.filter((e) => e.kind === 'audio').length,
    places: browsePlaces(),
  }
}

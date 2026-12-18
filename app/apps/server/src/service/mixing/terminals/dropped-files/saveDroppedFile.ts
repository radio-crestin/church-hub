import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'

import { droppedFileName } from './droppedFileName'
import { requireShellRunner } from '../access/requireShellRunner'
import type { TerminalCaller } from '../access/TerminalCaller'
import { DROPPED_FILE_MAX_BYTES, DROPPED_FILES_DIR } from '../constants'
import { TerminalError } from '../TerminalError'
import { terminalRegistry } from '../terminalRegistry'

/** `name`, or `name (2).ext`, `name (3).ext`… when it is taken in `dir`. */
function freePath(dir: string, name: string): string {
  const ext = extname(name)
  const stem = name.slice(0, name.length - ext.length)
  let path = join(dir, name)
  for (let n = 2; existsSync(path); n++) {
    path = join(dir, `${stem} (${n})${ext}`)
  }
  return path
}

/**
 * Saves a file dropped on a terminal in its session's folder
 * (`<session>/files/`), never over another, and returns its full path for
 * the terminal to be given. Only who may type in terminals drops files.
 */
export function saveDroppedFile(
  id: string,
  name: string,
  bytes: Uint8Array,
  caller: TerminalCaller,
): string {
  requireShellRunner(caller, 'Dropping a file on a terminal')
  const session = terminalRegistry.get(id)
  if (!session) throw new TerminalError('No such terminal', 404)
  if (bytes.byteLength > DROPPED_FILE_MAX_BYTES) {
    throw new TerminalError(
      `A dropped file is at most ${DROPPED_FILE_MAX_BYTES / 1024 / 1024} MB`,
      413,
    )
  }
  const dir = join(session.sessionDir, DROPPED_FILES_DIR)
  mkdirSync(dir, { recursive: true })
  const path = freePath(dir, droppedFileName(name))
  writeFileSync(path, bytes, { flag: 'wx' })
  return path
}

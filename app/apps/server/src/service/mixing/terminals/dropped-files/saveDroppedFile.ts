import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'

import { droppedFileName } from './droppedFileName'
import { readCappedBody } from './readCappedBody'
import { requireShellRunner } from '../access/requireShellRunner'
import type { TerminalCaller } from '../access/TerminalCaller'
import {
  DROPPED_FILE_MAX_BYTES,
  DROPPED_FILES_DIR,
  DROPPED_FILES_MAX,
} from '../constants'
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
 * the terminal to be given. Only who may type in terminals drops files:
 * that, the session's file count and the size are checked before the body
 * is read, and the body is read no further than DROPPED_FILE_MAX_BYTES.
 */
export async function saveDroppedFile(
  id: string,
  name: string,
  req: Request,
  caller: TerminalCaller,
): Promise<string> {
  requireShellRunner(caller, 'Dropping a file on a terminal')
  const session = terminalRegistry.get(id)
  if (!session) throw new TerminalError('No such terminal', 404)
  const dir = join(session.sessionDir, DROPPED_FILES_DIR)
  if (existsSync(dir) && readdirSync(dir).length >= DROPPED_FILES_MAX) {
    throw new TerminalError(
      `A session keeps at most ${DROPPED_FILES_MAX} dropped files: start a new one`,
      413,
    )
  }
  const bytes = await readCappedBody(req, DROPPED_FILE_MAX_BYTES)
  mkdirSync(dir, { recursive: true })
  const path = freePath(dir, droppedFileName(name))
  writeFileSync(path, bytes, { flag: 'wx' })
  return path
}

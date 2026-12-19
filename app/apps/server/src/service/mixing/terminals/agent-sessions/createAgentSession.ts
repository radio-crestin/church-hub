import { randomUUID } from 'node:crypto'
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { safeRelativePath } from './safeRelativePath'
import { sessionsDir } from './sessionsDir'
import { SESSION_MAX_BYTES, SESSION_MAX_FILES } from '../constants'
import type { SessionFile } from '../types'

/**
 * A new session folder with its files (the agent's MCP config and know-how),
 * as AI Mixing's create_agent_session: `<sessions dir>/<uuid>`. Returns its
 * path, canonical on macOS and Linux (`/var` is `/private/var` on a Mac).
 */
export function createAgentSession(files: SessionFile[]): string {
  if (files.length > SESSION_MAX_FILES) {
    throw new Error(`A session has at most ${SESSION_MAX_FILES} files`)
  }
  const total = files.reduce(
    (sum, file) => sum + Buffer.byteLength(file.content),
    0,
  )
  if (total > SESSION_MAX_BYTES) throw new Error('A session folder is too big')
  for (const file of files) {
    if (!safeRelativePath(file.path)) {
      throw new Error(`Not a session file path: ${file.path}`)
    }
  }
  const dir = join(sessionsDir(), randomUUID())
  mkdirSync(dir, { recursive: true })
  for (const file of files) {
    const target = join(dir, file.path)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, file.content)
  }
  return process.platform === 'win32' ? dir : realpathSync(dir)
}

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { analysisPaths } from './analysisPaths'
import type { WorkspaceKind } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** What a workspace's folder may be named: one plain path segment. */
export const WORKSPACE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

export const FOLDER: Record<WorkspaceKind, string> = {
  mixer: 'consoles',
  room: 'rooms',
}

const README = (kind: WorkspaceKind, name: string) => `# ${name}: workspace

What agents keep about this ${kind === 'mixer' ? 'console' : 'room'} beyond a session, in Church Hub's data folder.

- history/<date> <time> <topic>/: one folder per analysis, check or change: results (JSON, CSV), plots,
  the page shown, the script that made it. Newest last by name.
- scripts/: scripts worth running again: Python (python_env) or a Rust project (rust_env, cargo new scripts/<name>).
- Anything else you put here stays here.

Findings worth remembering go in the memory (the *_memory_add_observation tools); the evidence goes here.
`

/** A console's or a room's workspace folder, made (with history/ and a README) the first time. */
export function workspaceDir(
  kind: WorkspaceKind,
  id: string,
  name = id,
): string {
  if (!WORKSPACE_ID.test(id) || id.includes('..')) {
    throw new MixingInputError(`Not a ${kind} id: ${id}`)
  }
  const dir = join(analysisPaths().workspaces, FOLDER[kind], id)
  mkdirSync(join(dir, 'history'), { recursive: true })
  const readme = join(dir, 'README.md')
  if (!existsSync(readme)) writeFileSync(readme, README(kind, name))
  return dir
}

import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { analysisPaths } from './analysisPaths'
import { installLock } from './installLock'
import { installRuns } from './installRuns'
import { MixingInputError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

/** What a removal keeps: how scripts find the server, and the libraries agents added. */
const KEPT = new Set(['server.json', 'packages.json'])

/** Removes the agents' Python to free its space; refused while it installs. */
export function removePythonEnv(): string {
  const p = analysisPaths().python
  if (installRuns.python || installLock.held(p.lock)) {
    throw new MixingInputError(
      'Python is installing: remove it once that finished',
    )
  }
  for (const name of existsSync(p.root) ? readdirSync(p.root) : []) {
    if (KEPT.has(name)) continue
    try {
      rmSync(join(p.root, name), { recursive: true, force: true })
    } catch (error) {
      throw new Error(
        `Could not remove ${name} (a script may still be running on it): ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }
  emitMixingEvent({ type: 'analysis' })
  return p.root
}

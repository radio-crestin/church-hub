import { existsSync } from 'node:fs'

import { installPythonEnv } from './installPythonEnv'
import { installRuns } from './installRuns'
import { listHash } from './listHash'
import { readLibraryList } from './readLibraryList'
import { readPythonState } from './readPythonState'
import { requireInstallAllowed } from './requireInstallAllowed'
import type { PythonState } from './types'

/**
 * Installs the env in the background when it is missing, failed or its
 * library list changed (or always, with force), unless a person turned installs off;
 * resolves to its state. An install already running here is joined.
 */
export function ensurePythonEnv(force = false): Promise<PythonState> {
  requireInstallAllowed()
  const list = readLibraryList()
  const hash = listHash(list)
  const state = readPythonState()
  const ready =
    state.status === 'ready' &&
    state.listHash === hash &&
    !!state.python &&
    existsSync(state.python)
  if (ready && !force) return Promise.resolve(state)
  installRuns.python ??= installPythonEnv(list, hash).finally(() => {
    installRuns.python = null
  })
  return installRuns.python
}

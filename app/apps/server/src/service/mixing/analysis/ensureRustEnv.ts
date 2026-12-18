import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { analysisPaths } from './analysisPaths'
import { exeName } from './exeName'
import { installRuns } from './installRuns'
import { installRustEnv } from './installRustEnv'
import { readRustState } from './readRustState'
import { requireInstallAllowed } from './requireInstallAllowed'
import type { RustState } from './types'

/** Installs the toolchain in the background when it isn't ready (or updates it, with force), if a person allowed it. */
export function ensureRustEnv(force = false): Promise<RustState> {
  requireInstallAllowed()
  const state = readRustState()
  const cargo = join(analysisPaths().rust.bin, exeName('cargo'))
  if (!force && state.status === 'ready' && existsSync(cargo))
    return Promise.resolve(state)
  installRuns.rust ??= installRustEnv().finally(() => {
    installRuns.rust = null
  })
  return installRuns.rust
}

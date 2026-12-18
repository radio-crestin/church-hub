import { rmSync } from 'node:fs'

import { analysisPaths } from './analysisPaths'
import { installRuns } from './installRuns'
import { MixingInputError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

/** Removes the agents' Rust toolchain to free its space; refused while it installs. */
export function removeRustEnv(): string {
  if (installRuns.rust) {
    throw new MixingInputError(
      'Rust is installing: remove it once that finished',
    )
  }
  const { root } = analysisPaths().rust
  rmSync(root, { recursive: true, force: true })
  emitMixingEvent({ type: 'analysis' })
  return root
}

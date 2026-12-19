import { existsSync, readFileSync } from 'node:fs'

import { analysisPaths } from './analysisPaths'
import { installRuns } from './installRuns'
import type { RustState } from './types'

/** The toolchain's state; an install that died midway reads as failed. */
export function readRustState(): RustState {
  const file = analysisPaths().rust.state
  if (!existsSync(file))
    return { status: 'missing', updatedAt: new Date(0).toISOString() }
  const state = JSON.parse(readFileSync(file, 'utf-8')) as RustState
  if (state.status === 'installing' && !installRuns.rust) {
    return {
      ...state,
      status: 'failed',
      error: 'The install stopped before it finished: install again.',
    }
  }
  return state
}

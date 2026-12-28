import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { analysisPaths } from './analysisPaths'
import { exeName } from './exeName'
import { installRuns } from './installRuns'
import type { RustState } from './types'
import { builtForOtherCpu } from '../../../utils/builtForOtherCpu'

/** The toolchain's state; an install that died midway, or one for another CPU, reads as failed. */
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
  const cargo = join(analysisPaths().rust.bin, exeName('cargo'))
  if (
    state.status === 'ready' &&
    existsSync(cargo) &&
    builtForOtherCpu(cargo)
  ) {
    return {
      ...state,
      status: 'failed',
      error: 'It is built for another kind of processor: install it again.',
    }
  }
  return state
}

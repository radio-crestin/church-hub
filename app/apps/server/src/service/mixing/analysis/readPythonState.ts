import { existsSync, readFileSync } from 'node:fs'

import { analysisPaths } from './analysisPaths'
import { installLock } from './installLock'
import type { PythonState } from './types'

/** The env's state; an install that died midway (no lock held) reads as failed. */
export function readPythonState(): PythonState {
  const paths = analysisPaths().python
  if (!existsSync(paths.state)) {
    return {
      status: 'missing',
      versions: {},
      failed: [],
      updatedAt: new Date(0).toISOString(),
    }
  }
  const state = JSON.parse(readFileSync(paths.state, 'utf-8')) as PythonState
  if (state.status === 'installing' && !installLock.held(paths.lock)) {
    return {
      ...state,
      status: 'failed',
      error: state.error ?? 'The install stopped before it finished.',
    }
  }
  return state
}

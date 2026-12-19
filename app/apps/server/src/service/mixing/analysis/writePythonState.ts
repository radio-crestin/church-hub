import { analysisPaths } from './analysisPaths'
import type { PythonState } from './types'
import { writeJsonFile } from './writeJsonFile'
import { emitMixingEvent } from '../mixingEvents'

export function writePythonState(state: PythonState): void {
  writeJsonFile(analysisPaths().python.state, state)
  emitMixingEvent({ type: 'analysis' })
}

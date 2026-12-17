import { analysisPaths } from './analysisPaths'
import type { RustState } from './types'
import { writeJsonFile } from './writeJsonFile'
import { emitMixingEvent } from '../mixingEvents'

export function writeRustState(state: RustState): void {
  writeJsonFile(analysisPaths().rust.state, state)
  emitMixingEvent({ type: 'analysis' })
}

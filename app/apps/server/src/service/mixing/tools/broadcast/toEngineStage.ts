import type { Stage } from '../../broadcast/types'

/** A stage as the tools take it (after insert n, 1-based) to the engine's (0-based). */
export function toEngineStage(
  stage: 'input' | 'output' | 'monitor' | { after: number },
): Stage {
  return typeof stage === 'string' ? stage : { after: stage.after - 1 }
}

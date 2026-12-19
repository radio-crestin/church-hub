import type { ActiveRecording } from './activeRecordings'
import { mixingLogger } from '../../logger'

/** The audio process counted `droppedFrames` lost so far; the first loss is logged as a warning (the total, when it ends). */
export function countDroppedFrames(
  active: ActiveRecording,
  droppedFrames: number,
): void {
  if (!(droppedFrames > active.droppedFrames)) return
  if (active.droppedFrames === 0) {
    mixingLogger.warn('A recording is losing audio: the computer fell behind', {
      id: active.id,
      droppedFrames,
    })
  }
  active.droppedFrames = droppedFrames
}

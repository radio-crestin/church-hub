import { MonitorRefusal } from './monitorRefusal'
import type { MonitorEnd } from './types'
import { AudioProcessError } from '../../audio/audioProcessError'

/**
 * Why a stream couldn't start, for its listeners. The audio process running
 * and still failing (`failed`) is a sound card it couldn't open: often one
 * another program holds. Anything else is the process itself.
 */
export function monitorEndOf(error: unknown): MonitorEnd {
  if (error instanceof MonitorRefusal) return error.end
  const cardNotOpened =
    error instanceof AudioProcessError && error.code === 'failed'
  return {
    code: cardNotOpened ? 'cardNotOpened' : 'audioProcess',
    message: error instanceof Error ? error.message : String(error),
  }
}

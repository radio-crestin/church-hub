import { mixingLogger } from '../../logger'
import { getPlayback } from '../../recordings/playback/currentPlayback'
import { stopPlayback } from '../../recordings/playback/stopPlayback'
import { systemWriter } from '../../recordings/recorder/systemWriter'

let timer: ReturnType<typeof setTimeout> | null = null

/**
 * Stops the test signal `id` after `ms` if it still plays: a signal nobody stops never keeps sounding in the room.
 * One timer at a time (one playback at a time); a newer signal replaces it.
 */
export function stopSignalAfter(id: string, ms: number): void {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    const playing = getPlayback()
    if (playing?.id !== id || playing.status === 'stopped') return
    stopPlayback(systemWriter('The test signal ran its time')).catch((error) =>
      mixingLogger.warn('The test signal could not be stopped', {
        error: String(error),
      }),
    )
  }, ms)
  timer.unref?.()
}

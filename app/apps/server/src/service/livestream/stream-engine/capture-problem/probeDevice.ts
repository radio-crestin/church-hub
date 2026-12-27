import { deviceInputArgs } from './deviceInputArgs'
import { isDeniedByWindows } from './isDeniedByWindows'
import { reasonOfFailure } from './reasonOfFailure'
import { createLogger } from '../../../../utils/logger'
import { runFfmpeg } from '../ffmpeg/runFfmpeg'
import type { CaptureProblem } from '../types'

const logger = createLogger('stream-engine')

/** A capture card may take a few seconds to find its signal. */
const PROBE_MS = 8_000

/**
 * Opens one camera or microphone alone and waits for its first picture or
 * sound: why it gives none, or null when it does.
 */
export async function probeDevice(
  kind: 'video' | 'audio',
  id: string,
  signal: AbortSignal,
): Promise<CaptureProblem['reason'] | null> {
  const tooLong = AbortSignal.timeout(PROBE_MS)
  const { code, stderr } = await runFfmpeg(
    [
      ...deviceInputArgs(kind, id),
      `-frames:${kind === 'video' ? 'v' : 'a'}`,
      '1',
      '-f',
      'null',
      '-',
    ],
    2 * PROBE_MS,
    AbortSignal.any([signal, tooLong]),
  )
  signal.throwIfAborted()
  if (code === 0) return null
  logger.warning(`The ${kind} device alone doesn't open:\n${stderr.trim()}`)
  if (await isDeniedByWindows(kind)) return 'denied'
  return tooLong.aborted ? 'silent' : reasonOfFailure(stderr)
}

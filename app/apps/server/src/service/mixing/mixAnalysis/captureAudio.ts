import { captureAsRouted } from './captureAsRouted'
import { rememberCapture } from './captures'
import { newCaptureId } from './newCaptureId'
import type { SendChoice } from './pickSends'
import { pruneCaptures } from './pruneCaptures'
import { captureAtTaps } from './taps/captureAtTaps'
import type { Capture, TapAt } from './types'
import { mixingLogger } from '../logger'
import { currentConsole } from '../recordings/currentConsole'
import type { MixWriter } from '../tools/types'

export interface CaptureInput extends SendChoice {
  seconds: number
  audioDevice?: string
  /** X32: take the channels at this point, the routing set for the capture's seconds and put back after. */
  at?: TapAt
}

/**
 * Audio of the connected console's channels for the mix analysis. Without `at` it changes nothing on the console
 * (captureAsRouted: a running recording's files, or the USB sends as routed now); with `at` it sets the X32's
 * routing for its seconds and puts it back (captureAtTaps). Kept for the analysis tools.
 */
export async function captureAudio(
  input: CaptureInput,
  writer: MixWriter,
  signal?: AbortSignal,
): Promise<Capture> {
  const { key } = currentConsole()
  const id = newCaptureId()
  const { at } = input
  const taken = at
    ? {
        ...(await captureAtTaps(id, { ...input, at }, writer, signal)),
        missing: [],
      }
    : await captureAsRouted(id, input, signal)
  const capture: Capture = {
    id,
    consoleKey: key,
    createdAt: new Date().toISOString(),
    ...taken,
  }
  rememberCapture(capture)
  pruneCaptures()
  mixingLogger.info('Mix analysis capture', {
    id,
    source: capture.source,
    at,
    tracks: capture.tracks.length,
    seconds: capture.durationS,
  })
  return capture
}

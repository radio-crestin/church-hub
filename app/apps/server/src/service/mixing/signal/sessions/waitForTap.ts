import { endPrompt } from './endPrompt'
import type { SignalPrompt } from './types'
import { updateSignalSession } from './updateSignalSession'
import { waitForPhone } from './waitForPhone'

export type TapWait =
  | {
      tappedAtMs: number
      /** When the window starts: the tap plus the page's countdown. */
      startMs: number
    }
  | { cancelled: string }

/**
 * Puts a one-button prompt on the phone page and waits for its tap: the
 * window then starts after the countdown, from the tap's own time. A Skip, no
 * tap in time or a caller that gives up takes the prompt down and says why.
 */
export async function waitForTap(
  input: {
    sessionId: string
    /** 0-based. */
    step: number
    prompt: Omit<SignalPrompt, 'seconds'>
    seconds: number
    waitSeconds: number
  },
  abort?: AbortSignal,
): Promise<TapWait> {
  const { sessionId, step } = input
  const sinceMs = Date.now()
  updateSignalSession(sessionId, {
    step,
    prompt: { ...input.prompt, seconds: input.seconds },
    message: null,
  })
  const waited = await waitForPhone(sessionId, step, ['tapped', 'skipped'], {
    sinceMs,
    timeoutMs: input.waitSeconds * 1000,
    signal: abort,
  })
  if (waited.kind !== 'acted' || waited.phone.state === 'skipped') {
    const skipped = waited.kind === 'acted'
    endPrompt(sessionId, skipped ? 'listenSkipped' : 'listenMissed')
    return {
      cancelled: skipped
        ? 'The user tapped Skip.'
        : waited.kind === 'timeout'
          ? `Nobody tapped the button within ${input.waitSeconds} s.`
          : 'Cancelled.',
    }
  }
  const tappedAtMs = waited.phone.atMs
  return {
    tappedAtMs,
    startMs: tappedAtMs + (input.prompt.countdownS ?? 0) * 1000,
  }
}

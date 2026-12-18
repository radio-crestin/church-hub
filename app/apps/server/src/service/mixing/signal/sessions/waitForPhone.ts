import { findPhoneState, onSignalSession } from './signalSessionStore'
import type { PhoneAction, PhoneState } from './types'

export type PhoneWait =
  | { kind: 'acted'; phone: PhoneState }
  | { kind: 'timeout' }
  | { kind: 'aborted' }

/**
 * Waits for the phone to do one of `states` on this step, at or after
 * `sinceMs`; with `promptId`, only a tap answering that prompt counts. It
 * hears the phone's report as it comes, so the tap's own time is kept.
 */
export function waitForPhone(
  id: string,
  step: number,
  states: PhoneAction[],
  options: {
    sinceMs?: number
    timeoutMs: number
    signal?: AbortSignal
    promptId?: string
  },
): Promise<PhoneWait> {
  const matches = (phone: PhoneState | null): phone is PhoneState =>
    phone !== null &&
    states.includes(phone.state) &&
    phone.step === step &&
    phone.atMs >= (options.sinceMs ?? 0) &&
    (!options.promptId || phone.promptId === options.promptId)
  return new Promise((resolve) => {
    const now = findPhoneState(id)
    if (matches(now)) return resolve({ kind: 'acted', phone: now })
    if (options.signal?.aborted) return resolve({ kind: 'aborted' })
    const finish = (result: PhoneWait) => {
      clearTimeout(timer)
      stop()
      options.signal?.removeEventListener('abort', aborted)
      resolve(result)
    }
    const aborted = () => finish({ kind: 'aborted' })
    const timer = setTimeout(
      () => finish({ kind: 'timeout' }),
      options.timeoutMs,
    )
    const stop = onSignalSession(id, (event) => {
      if (event.type !== 'state') return
      if (matches(event.view.phone))
        finish({ kind: 'acted', phone: event.view.phone })
    })
    options.signal?.addEventListener('abort', aborted, { once: true })
  })
}

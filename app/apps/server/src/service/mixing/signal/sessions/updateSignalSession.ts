import { getSignalSession } from './getSignalSession'
import { upsertSignalSession } from './signalSessionStore'
import type {
  MessageTone,
  SignalMessageKey,
  SignalPrompt,
  SignalSession,
} from './types'
import { MixingInputError } from '../../console/mixingErrors'
import { type MicResult, withResult } from '../levels/compareMics'
import type { SignalSpec } from '../testSignal/signalKinds'

export interface SignalSessionPatch {
  /** 0-based. */
  step?: number
  message?: {
    text: string
    tone?: MessageTone
    key?: SignalMessageKey
    values?: Record<string, string | number>
  } | null
  /** The one-button prompt; null takes it down. */
  prompt?: SignalPrompt | null
  status?: SignalSession['status']
  signal?: SignalSpec
  /** A check to remember for the comparison table (a mic checked again replaces its result). */
  addResult?: MicResult
}

/** Changes what the page shows; the page and the app hear it at once. */
export function updateSignalSession(
  id: string,
  patch: SignalSessionPatch,
  now = new Date(),
): SignalSession {
  const session = structuredClone(getSignalSession(id))
  // A finished page is final: a late check result or a stray update can't reopen or change it.
  if (session.status !== 'active')
    throw new MixingInputError(
      `This signal page is ${session.status}: start a new one with signal_phone_start`,
    )
  if (patch.step !== undefined) {
    if (patch.step < 0 || patch.step >= session.steps.length)
      throw new MixingInputError(
        `Step ${patch.step + 1} is not one of the ${session.steps.length} steps`,
      )
    session.step = patch.step
  }
  if (patch.message === null) delete session.message
  else if (patch.message) {
    const { text, tone, key, values } = patch.message
    session.message = {
      text,
      tone: tone ?? 'info',
      at: now.toISOString(),
      ...(key && { key }),
      ...(values && { values }),
    }
  }
  if (patch.prompt === null) delete session.prompt
  else if (patch.prompt) session.prompt = patch.prompt
  if (patch.addResult)
    session.results = withResult(session.results, patch.addResult)
  if (patch.status) session.status = patch.status
  if (patch.signal) session.signal = patch.signal
  session.updatedAt = now.toISOString()
  upsertSignalSession(session)
  return session
}

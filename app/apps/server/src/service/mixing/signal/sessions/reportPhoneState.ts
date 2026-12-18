import { findSignalSession, upsertPhoneState } from './signalSessionStore'
import { PHONE_ACTIONS, type PhoneAction, type PhoneState } from './types'
import { MixingInputError } from '../../console/mixingErrors'

const MAX_FILE_NAME = 120
const MAX_PROMPT_ID = 32

/**
 * What the phone did (Play, Stop, "I'm at the mic", a prompt's tap), as its
 * page reports it; also what a dry run writes to stand in for a phone.
 */
export function reportPhoneState(
  id: string,
  report: {
    state: string
    step: number
    source: string
    fileName?: string
    promptId?: string
  },
  now = Date.now(),
): PhoneState {
  const session = findSignalSession(id)
  if (!session) throw new MixingInputError('This test signal link has expired')
  const known =
    PHONE_ACTIONS.includes(report.state as PhoneAction) &&
    (report.source === 'signal' || report.source === 'own-file')
  if (
    !known ||
    !Number.isInteger(report.step) ||
    report.step < 0 ||
    report.step >= session.steps.length
  )
    throw new MixingInputError('Unknown phone state')
  const phone: PhoneState = {
    state: report.state as PhoneAction,
    step: report.step,
    source: report.source as PhoneState['source'],
    ...(report.source === 'own-file' &&
      report.fileName && {
        fileName: String(report.fileName).slice(0, MAX_FILE_NAME),
      }),
    ...(report.promptId && {
      promptId: String(report.promptId).slice(0, MAX_PROMPT_ID),
    }),
    atMs: now,
  }
  upsertPhoneState(id, phone)
  return phone
}

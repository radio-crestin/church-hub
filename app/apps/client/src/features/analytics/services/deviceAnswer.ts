import { isMobile, isTauri } from '~/config'
import {
  type AnalyticsConsent,
  fetchConsent,
  saveComputerAnswer,
  type UsageDataAnswer,
} from './analyticsConsent'
import { forgetDeviceId } from './deviceId'
import { USAGE_DATA_ANSWER_KEY } from './usageDataAnswerKey'

/**
 * The desktop app's windows on the church computer share one answer, kept
 * by its server (analytics.json): the projector and pop-out windows follow
 * the main window's, and the server and desktop shell report under it too.
 */
export const answersAsComputer = (): boolean => isTauri() && !isMobile()

export function getLocalAnswer(): UsageDataAnswer | null {
  const saved = localStorage.getItem(USAGE_DATA_ANSWER_KEY)
  return saved === 'accepted' || saved === 'declined' ? saved : null
}

/** This device's answer, from its own storage or the computer's server. */
export function answerIn(
  consent: AnalyticsConsent | null,
): UsageDataAnswer | null {
  if (!answersAsComputer()) return getLocalAnswer()
  return consent?.computer?.answer ?? null
}

/**
 * Records this device's answer, in its storage or with the computer's
 * server; a no deletes the device's id at once (a later yes makes a new one).
 */
export async function saveAnswer(accepted: boolean): Promise<AnalyticsConsent> {
  if (answersAsComputer()) return saveComputerAnswer(accepted)
  localStorage.setItem(
    USAGE_DATA_ANSWER_KEY,
    accepted ? 'accepted' : 'declined',
  )
  if (!accepted) forgetDeviceId()
  return fetchConsent()
}

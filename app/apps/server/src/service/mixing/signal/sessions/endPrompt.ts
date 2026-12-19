import { sayOnPage } from './sayOnPage'
import { findSignalSession } from './signalSessionStore'
import { updateSignalSession } from './updateSignalSession'

/** Takes a tap prompt down and says how it went; a page that ended meanwhile is left as it is. */
export function endPrompt(
  sessionId: string,
  key: 'listenDone' | 'listenSkipped' | 'listenMissed',
) {
  if (findSignalSession(sessionId)?.status !== 'active') return
  updateSignalSession(sessionId, { prompt: null })
  sayOnPage(sessionId, key, key === 'listenDone' ? 'ok' : 'warn')
}

import type { ConversationSession } from './ConversationSession'
import type { ConversationAnswer } from './types'
import { mixingLogger } from '../../logger'

const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((part) => typeof part === 'string')

const answers = (value: unknown): value is Record<string, string> =>
  Boolean(value) &&
  typeof value === 'object' &&
  Object.values(value as object).every((part) => typeof part === 'string')

/**
 * A conversation viewer's message: `say` (text, and the paths of files it
 * dropped), `answer` (a permission prompt or a question) or `stop`. False
 * when it was refused (a viewer who may only watch, a prompt already
 * answered); what is said is never logged.
 */
export function conversationMessage(
  session: ConversationSession,
  viewerId: number,
  message: string,
): boolean {
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(message)
  } catch {
    mixingLogger.debug('A conversation viewer sent something unreadable')
    return true
  }
  switch (parsed.t) {
    case 'say':
      return (
        typeof parsed.text === 'string' &&
        strings(parsed.files) &&
        session.say(viewerId, parsed.text, parsed.files)
      )
    case 'answer': {
      if (typeof parsed.requestId !== 'string') return false
      let answer: ConversationAnswer
      if (answers(parsed.answers)) {
        answer = { requestId: parsed.requestId, answers: parsed.answers }
      } else if (typeof parsed.allow === 'boolean') {
        answer = {
          requestId: parsed.requestId,
          allow: parsed.allow,
          always: parsed.always === true,
        }
      } else return false
      return session.answer(viewerId, answer)
    }
    case 'stop':
      return session.stop(viewerId)
    default:
      // A terminal's own messages (resize, activate) mean nothing here.
      return true
  }
}

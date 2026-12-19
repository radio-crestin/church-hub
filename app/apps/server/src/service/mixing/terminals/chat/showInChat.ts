import { conversationOf } from './conversationOf'
import type { ToolCaller } from '../../mcp/types'
import type { QuestionUiInput } from '../../question-ui/schemas/questionUiSchema'
import { toShownUi } from '../../question-ui/toShownUi'

/**
 * show_ui: a component in the caller's Church Hub chat as an explanation,
 * with what the agent says about it. An agent outside a Church Hub chat is
 * told to explain in words.
 */
export async function showInChat(
  input: { text: string; ui: QuestionUiInput },
  caller: ToolCaller,
) {
  const chat = conversationOf(caller.sessionId)
  if (!chat) {
    return {
      shown: false,
      then: 'You are not in a Church Hub chat: explain it in words in your own chat.',
    }
  }
  const ui = await toShownUi(input.ui)
  if (!chat.show(input.text, ui.shown)) {
    return { shown: false, then: 'This chat has ended: nothing was shown.' }
  }
  return {
    shown: true,
    ...(ui.warnings.length && { warnings: ui.warnings }),
  }
}

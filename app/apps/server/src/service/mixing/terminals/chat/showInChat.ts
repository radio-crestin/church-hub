import { conversationOf } from './conversationOf'
import type { ToolCaller } from '../../mcp/types'
import type { QuestionUiInput } from '../../question-ui/schemas/questionUiSchema'
import { toShownUi } from '../../question-ui/toShownUi'

/**
 * show_ui: a component in the caller's Church Hub chat as an explanation,
 * with what the agent says about it. It is compiled first, so an agent
 * outside a Church Hub chat still hears what is wrong with its own
 * component, and is told to explain in words.
 */
export async function showInChat(
  input: { text: string; ui: QuestionUiInput },
  caller: ToolCaller,
) {
  const ui = await toShownUi(input.ui)
  const warnings = ui.warnings.length ? { warnings: ui.warnings } : {}
  const chat = conversationOf(caller.sessionId)
  if (!chat) {
    return {
      shown: false,
      then: 'You are not in a Church Hub chat: explain it in words in your own chat.',
      ...warnings,
    }
  }
  if (!chat.show(input.text, ui.shown)) {
    return {
      shown: false,
      then: 'This chat has ended: nothing was shown.',
      ...warnings,
    }
  }
  return { shown: true, ...warnings }
}

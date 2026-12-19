import { conversationOf } from './conversationOf'
import type { ToolCaller } from '../../mcp/types'
import type { MixerKind } from '../../mixers/types'
import { findPlaybook } from '../../playbooks/findPlaybook'
import { reportProgress } from '../../playbooks/runs/reportProgress'
import type { QuestionUiInput } from '../../question-ui/schemas/questionUiSchema'
import { toShownUi } from '../../question-ui/toShownUi'
import type { QuestionContext } from '../conversation/types'

export interface AskInput {
  question: string
  header?: string
  options: { label: string; description: string }[]
  multiSelect: boolean
  ui?: QuestionUiInput
  playbookId?: string
  step?: number
  mixer?: MixerKind
}

/**
 * ask_user: the question as a card in the caller's Church Hub chat (the app
 * shows a notice until it is answered), the playbook run waiting for the
 * user, with its component (an agent-made one compiled: its errors are the
 * agent's to fix). An agent outside a Church Hub chat is told to ask in its own.
 */
export async function askInChat(input: AskInput, caller: ToolCaller) {
  const chat = conversationOf(caller.sessionId)
  if (!chat) {
    return {
      asked: false,
      then: 'You are not in a Church Hub chat: ask in your own chat (in Claude Code with AskUserQuestion; elsewhere with the options numbered) and wait for the answer.',
    }
  }
  const playbook = input.playbookId ? findPlaybook(input.playbookId) : undefined
  const step =
    playbook && input.step ? playbook.playbook.steps[input.step - 1] : undefined
  const context: QuestionContext = {
    ...(playbook && { playbookTitle: playbook.playbook.title }),
    ...(step && { step: step.number, stepTitle: step.title }),
    ...((input.mixer ?? step?.mixer) && { mixer: input.mixer ?? step?.mixer }),
  }
  const ui = input.ui ? await toShownUi(input.ui) : undefined
  const requestId = chat.ask(
    {
      question: input.question,
      header: input.header ?? step?.title ?? '',
      options: input.options,
      multiSelect: input.multiSelect,
      ...(ui && { ui: ui.shown }),
    },
    context,
  )
  if (!requestId) {
    return { asked: false, then: 'This chat has ended: nothing was asked.' }
  }
  if (playbook && step) {
    reportProgress(
      {
        playbookId: playbook.id,
        step: step.number,
        status: 'waiting-for-user',
      },
      caller,
    )
  }
  return {
    asked: true,
    then: "Asked. End your turn now: the user's answer comes as their next message.",
    ...(ui?.warnings.length && { warnings: ui.warnings }),
  }
}

import { conversationOf } from '../../terminals/chat/conversationOf'
import type { PlaybookItemStatus } from '../../terminals/conversation/types'
import type { Playbook } from '../types'

/** Tells a session's chat a step was done or skipped, or the playbook ended (nothing for a terminal). */
export function postStepToChat(
  sessionId: string | null | undefined,
  playbook: { id: string; playbook: Playbook },
  step: number,
  status: PlaybookItemStatus,
  note: string | null,
): void {
  const chat = conversationOf(sessionId)
  const current = playbook.playbook.steps[step - 1]
  if (!chat || !current) return
  chat.post({
    id: `playbook-${playbook.id}-${step}-${status}-${Date.now().toString(36)}`,
    kind: 'playbook',
    playbookId: playbook.id,
    playbookTitle: playbook.playbook.title,
    step,
    totalSteps: playbook.playbook.steps.length,
    stepTitle: current.title,
    status,
    mixer: current.mixer ?? null,
    note,
  })
}

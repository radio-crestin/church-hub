import { Check, CircleSlash, Square, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MixerTag } from '../../../mixers/components/MixerTag'
import type { ConversationItem } from '../types'

type PlaybookItem = Extract<ConversationItem, { kind: 'playbook' }>

const ICONS = {
  'step-done': Check,
  done: Check,
  skipped: CircleSlash,
  failed: X,
  stopped: Square,
} as const

/** A playbook step the agent finished or skipped, or the playbook's end, as one line in the chat. */
export function PlaybookStepLine({ item }: { item: PlaybookItem }) {
  const { t } = useTranslation('mixing')
  const Icon = ICONS[item.status]
  const text =
    item.status === 'step-done' || item.status === 'skipped'
      ? t(
          `terminals.conversation.playbook.${item.status === 'skipped' ? 'skipped' : 'stepDone'}`,
          { step: item.step, title: item.stepTitle },
        )
      : t(`terminals.conversation.playbook.${item.status}`, {
          playbook: item.playbookTitle,
          step: item.step,
        })
  return (
    <div
      data-testid="mixing-conversation-playbook"
      data-status={item.status}
      className="flex max-w-[min(100%,48rem)] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line px-3 py-2"
    >
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-field text-fg">
        <Icon aria-hidden strokeWidth={2} className="h-3 w-3" />
      </span>
      <span className="min-w-0 text-sm font-medium text-fg">{text}</span>
      {item.mixer && <MixerTag kind={item.mixer} />}
      {item.note && (
        <span className="min-w-0 basis-full pl-8 text-sm text-fg-label">
          {item.note}
        </span>
      )}
    </div>
  )
}
